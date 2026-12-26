import { PbfWriter } from 'pbf';
import { vi } from 'vitest';
import osmi from '../../../modules/services/osmi';

// A single point at the center of the tile, with the tags used by OSM Inspector.
function pointTile(source, wayID = '42') {
    const pbf = new PbfWriter();
    pbf.writeMessage(3, (_, layer) => {
        layer.writeVarintField(15, 2);
        layer.writeStringField(1, source);
        layer.writeMessage(2, (_, feature) => {
            feature.writePackedVarint(2, [0, 0, 1, 1]);
            feature.writeVarintField(3, 1);
            feature.writePackedVarint(4, [9, 4096, 4096]);
        });
        layer.writeStringField(3, 'way_id');
        layer.writeStringField(3, 'ogc_fid');
        layer.writeMessage(4, (_, value) => value.writeStringField(1, wayID));
        layer.writeMessage(4, (_, value) => value.writeVarintField(5, 7));
    });
    return pbf.finish();
}

describe('OSM Inspector', function() {
    let projection, request;

    beforeEach(function() {
        projection = iD.geoRawMercator()
            .scale(iD.geoZoomToScale(12))
            .translate([0, 0])
            .clipExtent([[0, 0], [256, 256]]);
        request = vi.fn();
        vi.stubGlobal('fetch', request);
    });

    afterEach(function() {
        osmi.reset();
        osmi.on('loaded.test', null);
        osmi.on('error.test', null);
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('loads both geometry checks and distinguishes matching feature IDs', async function() {
        request.mockImplementation(url => Promise.resolve(new Response(pointTile(url.split('/')[4]))));
        const loaded = vi.fn();
        osmi.on('loaded.test', loaded);
        osmi.loadIssues(projection);
        osmi.loadIssues(projection);
        await vi.waitFor(() => expect(loaded).toHaveBeenCalledTimes(2));
        osmi.loadIssues(projection);
        expect(request).toHaveBeenCalledTimes(2);
        const issues = osmi.getItems(projection);
        expect(issues.map(d => d.itemType)).toEqual(['geometry_self_intersection_points', 'geometry_duplicate_node_in_way_node']);
        expect(issues[0].elems).toEqual(['w42']);
        expect(osmi.getError(issues[1].id)).toBe(issues[1]);
        expect(projection(issues[0].loc)[0]).toBeCloseTo(128);
        expect(projection(issues[0].loc)[1]).toBeCloseTo(128);
    });

    it('ignores empty tiles and invalid way references', async function() {
        request.mockResolvedValueOnce(new Response(null, { status: 204 }))
            .mockResolvedValueOnce(new Response(pointTile('geometry_duplicate_node_in_way_node', 'bad')));
        osmi.loadIssues(projection);
        await Promise.all(request.mock.results.map(result => result.value));
        osmi.loadIssues(projection);
        expect(osmi.getItems(projection)).toEqual([]);
        expect(request).toHaveBeenCalledTimes(2);
    });

    it('backs off after a failed request and retries on a later redraw', async function() {
        vi.useFakeTimers();
        const error = vi.fn();
        osmi.on('error.test', error);
        request.mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(new Response(null, { status: 204 }))
            .mockResolvedValueOnce(new Response(null, { status: 204 }));
        osmi.loadIssues(projection);
        await vi.advanceTimersByTimeAsync(1);
        expect(error).toHaveBeenCalledOnce();
        osmi.loadIssues(projection);
        expect(request).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(30000);
        osmi.loadIssues(projection);
        expect(request).toHaveBeenCalledTimes(3);
    });

    it('cancels outstanding requests when leaving a tile or resetting', function() {
        request.mockImplementation(() => new Promise(() => {}));
        osmi.loadIssues(projection);
        projection.translate([-256, 0]);
        osmi.loadIssues(projection);
        expect(request.mock.calls[0][1].signal.aborted).toBe(true);
        expect(request.mock.calls[2][1].signal.aborted).toBe(false);
        osmi.reset();
        expect(request.mock.calls[2][1].signal.aborted).toBe(true);
    });
});
