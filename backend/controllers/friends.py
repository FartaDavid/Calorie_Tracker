from datetime import datetime

from flask import request, jsonify

from ..config import Config
from ..models import MealPresenter
from .base import Controller, login_required


# Mutual Friends & Progress Sharing
class FriendsController(Controller):
    ROUTES = [
        ('/api/friends', 'list_friends', ['GET']),
        ('/api/friends/add', 'add_friend', ['POST']),
        ('/api/friends/remove', 'remove_friend', ['POST']),
        ('/api/friends/progress/<friend_username>', 'get_friend_progress', ['GET']),
    ]

    @login_required({})
    def list_friends(self):
        me = self.current_user()
        target_date = self.requested_date(request.args.get('date'))

        with self.db.session() as db:
            added_by_me = db.friendships.added_by(me)
            added_me = db.friendships.who_added(me)

            mutual_usernames = sorted(added_by_me & added_me)
            outgoing_pending = sorted(added_by_me - added_me)
            incoming_requests = sorted(added_me - added_by_me)

            mutual_list = []
            for friend in mutual_usernames:
                f_goal = db.users.get_daily_goal(friend)
                if f_goal is None:
                    f_goal = Config.DEFAULT_DAILY_GOAL

                sum_row = db.meals.daily_totals(friend, target_date)
                mutual_list.append({
                    'username': friend,
                    'daily_goal': f_goal,
                    'calories': int(sum_row[0] or 0),
                    'protein': round(float(sum_row[1] or 0), 1)
                })

        return jsonify({
            'mutual': mutual_list,
            'outgoing': outgoing_pending,
            'incoming': incoming_requests
        })

    @login_required({'status': 'unauthorized'})
    def add_friend(self):
        me = self.current_user()
        data = request.json
        target = (data.get('username') or '').strip().lower()

        if not target:
            return jsonify({'status': 'error', 'message': 'Please enter a username.'}), 400
        if target == me:
            return jsonify({'status': 'error', 'message': 'You cannot add yourself as a friend.'}), 400

        with self.db.session() as db:
            if not db.users.exists(target):
                return jsonify({'status': 'error', 'message': f'User "{target}" does not exist.'}), 404

            db.friendships.add(me, target, datetime.now().isoformat())
            is_mutual = db.friendships.exists(target, me)

        if is_mutual:
            return jsonify({
                'status': 'succes',
                'mutual': True,
                'message': f'You and {target} are now mutual friends! You can view their progress.'
            })
        return jsonify({
            'status': 'succes',
            'mutual': False,
            'message': f'Friend request sent to {target}. Progress unlocks once they add you back.'
        })

    @login_required({'status': 'unauthorized'})
    def remove_friend(self):
        data = request.json
        target = (data.get('username') or '').strip().lower()

        with self.db.session() as db:
            db.friendships.remove(self.current_user(), target)
        return jsonify({'status': 'removed'})

    @login_required({'status': 'unauthorized'})
    def get_friend_progress(self, friend_username):
        me = self.current_user()
        friend = friend_username.strip().lower()
        target_date = self.requested_date(request.args.get('date'))

        with self.db.session() as db:
            # Verify strict mutual friendship
            i_added = db.friendships.exists(me, friend)
            they_added = db.friendships.exists(friend, me)

            if not (i_added and they_added):
                return jsonify({'status': 'forbidden', 'message': 'Mutual friendship is required to view progress.'}), 403

            f_goal = db.users.get_daily_goal(friend)
            if f_goal is None:
                return jsonify({'status': 'not_found'}), 404

            f_weight = db.weights.latest(friend)
            rows = db.meals.list_shared_for_day(friend, target_date)

        return jsonify({
            'status': 'succes',
            'username': friend,
            'date': target_date,
            'daily_goal': f_goal,
            'macro_targets': self.nutrition.compute_macro_targets(f_goal, f_weight),
            'meals': [MealPresenter.shared_meal(r) for r in rows]
        })
