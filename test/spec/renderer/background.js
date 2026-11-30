describe('iD.rendererBackground', function() {
    it('persists custom imagery offsets between sessions', async function() {
        const offset = [0.001, -0.002];
        iD.prefs('background-custom-offset', null);

        const firstContext = iD.coreContext().assetPath('../dist/').init();
        firstContext.connection = () => ({ imageryBlocklists: () => [] });
        await firstContext.background().ensureLoaded();
        const firstCustom = firstContext.background().findSource('custom');
        firstCustom.template('https://example.com/{z}/{x}/{y}.png');
        firstContext.background().baseLayerSource(firstCustom);
        firstContext.background().offset(offset);

        const secondContext = iD.coreContext().assetPath('../dist/').init();
        secondContext.connection = () => ({ imageryBlocklists: () => [] });
        await secondContext.background().ensureLoaded();
        const secondCustom = secondContext.background().findSource('custom');
        secondCustom.template('https://example.com/{z}/{x}/{y}.png');
        secondContext.background().baseLayerSource(secondCustom);

        expect(secondContext.background().offset()).toEqual(offset);
        iD.prefs('background-custom-offset', null);
    });
});
