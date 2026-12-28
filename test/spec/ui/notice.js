import { setTimeout } from 'node:timers/promises';
import { select as d3_select } from 'd3-selection';

describe('iD.uiNotice', function() {
    var context, container, mapCenter, mapZoom;

    beforeEach(function() {
        mapCenter = [0, 0];
        mapZoom = 18;
        context = iD.coreContext().init();
        var mapObj = {
            zoom: function() { return mapZoom; },
            center: function() { return mapCenter; },
            zoomEase: vi.fn(),
            on: function(ev, fn) {
                if (ev === 'move.notice') mapObj._onMove = fn;
                return mapObj;
            }
        };
        context.map = function() { return mapObj; };
        context._noticeMap = mapObj;

        container = d3_select('body')
            .append('div')
            .attr('class', 'ideditor');

        container.call(iD.uiNotice(context));
    });

    afterEach(function() {
        container.remove();
    });

    it('hides far-edits notice when there are no edits', function() {
        expect(container.select('.far-edits-notice').style('display')).toEqual('none');
    });

    it('shows far-edits notice when panned >100km away from unsaved edits and hides on dismiss', async () => {
        var n1 = new iD.osmNode({ id: 'n-1', loc: [0, 0] });
        context.perform(iD.actionAddEntity(n1), 'add node');
        await setTimeout(250);

        // Near edits -> hidden
        expect(container.select('.far-edits-notice').style('display')).toEqual('none');

        // Pan ~5 degrees (~550 km) away
        mapCenter = [5, 5];
        context._noticeMap._onMove();
        await setTimeout(550);

        expect(container.select('.far-edits-notice').style('display')).toEqual('inline-flex');

        // Dismiss -> hidden
        container.select('.far-edits-dismiss').node().dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(container.select('.far-edits-notice').style('display')).toEqual('none');
    });
});
