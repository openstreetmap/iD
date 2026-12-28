describe('iD.operationOrthogonalize', function () {
    let graph;

    const fakeContext = {
        graph: () => graph,
        entity: id => graph.entity(id),
        projection: iD.geoRawMercator()
    };

    beforeEach(function () {
        graph = new iD.coreGraph([
            new iD.osmNode({ id: 'n1', loc: [0, 0] }),
            new iD.osmNode({ id: 'n2', loc: [2, 0] }),
            new iD.osmNode({ id: 'n3', loc: [2.2, 2] }),
            new iD.osmNode({ id: 'n4', loc: [0, 2] }),
            new iD.osmWay({ id: 'w1', nodes: ['n1', 'n2', 'n3', 'n4', 'n1'], tags: { building: 'yes' } })
        ]);
    });

    describe('#getAuxiliaryGeometry', function () {
        it('previews the way when the way is selected', function () {
            const result = iD.operationOrthogonalize(fakeContext, ['w1']).getAuxiliaryGeometry();
            expect(result.map(d => d.id)).to.eql(['w1']);
        });

        it('previews the parent way when a single vertex is selected', function () {
            const result = iD.operationOrthogonalize(fakeContext, ['n2']).getAuxiliaryGeometry();
            expect(result.map(d => d.id)).to.eql(['w1']);
        });
    });
});
