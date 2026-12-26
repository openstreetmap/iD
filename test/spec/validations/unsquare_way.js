describe('iD.validations.unsquare_way', () => {
    let originalOsm;

    beforeEach(() => {
        originalOsm = iD.services.osm;
        iD.services.osm = { isDataLoaded: () => true };
        iD.prefs('validate-square-degrees', null);
    });

    afterEach(() => {
        iD.services.osm = originalOsm;
        iD.prefs('validate-square-degrees', null);
    });

    /** @param {number} offset - how far one corner is moved away from a perfect square */
    function validate(offset) {
        const graph = new iD.coreGraph([
            new iD.osmNode({ id: 'a', loc: [0, 0] }),
            new iD.osmNode({ id: 'b', loc: [10, 0] }),
            new iD.osmNode({ id: 'c', loc: [10 + offset, 10] }),
            new iD.osmNode({ id: 'd', loc: [0, 10] }),
            new iD.osmWay({ id: 'w', nodes: ['a', 'b', 'c', 'd', 'a'], tags: { building: 'yes', area: 'yes' } })
        ]);
        const validator = iD.validationUnsquareWay({ projection: loc => loc });
        return validator(graph.entity('w'), graph);
    }

    it('ignores square buildings', () => {
        expect(validate(0)).toHaveLength(0);
    });

    it('flags slightly unsquare buildings if the threshold was never customized', () => {
        const issues = validate(0.7);  // ~4°
        expect(issues).toHaveLength(1);
        expect(issues[0].type).toBe('unsquare_way');
        expect(issues[0].hash).toBe(5);
    });

    it('ignores buildings which exceed the default threshold', () => {
        expect(validate(2)).toHaveLength(0);  // ~11°
    });

    it('respects a customized threshold', () => {
        iD.prefs('validate-square-degrees', '1');
        expect(validate(0.7)).toHaveLength(0);
        iD.prefs('validate-square-degrees', '15');
        expect(validate(2)).toHaveLength(1);
    });

    it('can be turned off by setting the threshold to 0', () => {
        iD.prefs('validate-square-degrees', '0');
        expect(validate(0.7)).toHaveLength(0);
    });
});
