describe('iD.rendererBackground', function() {
    async function createContext() {
        const context = iD.coreContext().assetPath('../dist/').init();
        context.connection = () => ({ imageryBlocklists: () => [] });
        await context.background().ensureLoaded();
        return context;
    }


    it('restores custom imagery offsets set directly', async function() {
        const pref = 'background-custom-offset';
        const offset = [0.001, -0.002];
        iD.prefs(pref, null);

        const firstContext = await createContext();
        const custom = firstContext.background().findSource('custom');
        custom.template('https://example.com/{z}/{x}/{y}.png');
        firstContext.background().baseLayerSource(custom);

        try {
            firstContext.background().offset(offset);
            expect(iD.prefs(pref)).toBe(JSON.stringify(offset));

            // The imagery index is shared across contexts, so reset its in-memory
            // source to make this test verify preference restoration.
            custom.offset([0, 0]);
            const secondContext = await createContext();
            secondContext.background().baseLayerSource(custom);

            expect(secondContext.background().offset()).toEqual(offset);
        } finally {
            custom.offset([0, 0]);
            iD.prefs(pref, null);
        }
    });


    it('persists custom imagery offsets changed with nudges', async function() {
        const pref = 'background-custom-offset';
        const offset = [10 / Math.pow(2, 18), 5 / Math.pow(2, 18)];
        iD.prefs(pref, null);

        const firstContext = await createContext();
        const custom = firstContext.background().findSource('custom');
        custom.template('https://example.com/{z}/{x}/{y}.png');
        firstContext.background().baseLayerSource(custom);

        try {
            firstContext.background().nudge([10, 5], 18);
            expect(iD.prefs(pref)).toBe(JSON.stringify(offset));

            // Simulate a fresh editor session despite the shared imagery cache.
            custom.offset([0, 0]);
            const secondContext = await createContext();
            secondContext.background().baseLayerSource(custom);

            expect(secondContext.background().offset()).toEqual(offset);
        } finally {
            custom.offset([0, 0]);
            iD.prefs(pref, null);
        }
    });
});
