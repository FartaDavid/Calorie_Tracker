// ==================== EXERCISE LIBRARY ====================
// Exercise list and photos come from the public-domain free-exercise-db project
// (https://github.com/yuhonas/free-exercise-db, Unlicense). The list is cached in
// static/data/exercises.json; photos are loaded from GitHub when shown.
class ExerciseLibrary {
    static get IMAGE_BASE() {
        return 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
    }

    static get MAX_RESULTS() {
        return 8;
    }

    constructor() {
        this.exercises = [];
    }

    async load() {
        try {
            const res = await ApiClient.get('/static/data/exercises.json');
            this.exercises = await res.json();
        } catch (e) {
            console.error('Could not load the exercise library', e);
        }
    }

    // Exercises whose name contains every word typed, starts-with matches first
    search(query) {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean);
        if (words.length === 0) return [];

        return this.exercises
            .filter(ex => words.every(w => ex.name.toLowerCase().includes(w)))
            .sort((a, b) => {
                const aStarts = a.name.toLowerCase().startsWith(words[0]) ? 0 : 1;
                const bStarts = b.name.toLowerCase().startsWith(words[0]) ? 0 : 1;
                return aStarts - bStarts || a.name.length - b.name.length;
            })
            .slice(0, ExerciseLibrary.MAX_RESULTS);
    }

    static imageUrl(imagePath) {
        return imagePath ? ExerciseLibrary.IMAGE_BASE + encodeURI(imagePath) : '';
    }
}
