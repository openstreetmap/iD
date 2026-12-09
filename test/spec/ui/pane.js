import { select as d3_select } from 'd3-selection';
import { uiPane } from '../../../modules/ui/pane';

describe('iD.uiPane', function() {
    var context, container, overMap, panesEl, onResizeSpy;

    beforeEach(function() {
        onResizeSpy = vi.fn();
        context = iD.coreContext().init();
        context.ui = function() {
            return {
                onResize: onResizeSpy,
                togglePanes: vi.fn()
            };
        };

        container = d3_select('body')
            .append('div')
            .attr('class', 'ideditor');

        overMap = container
            .append('div')
            .attr('class', 'over-map');

        overMap.node().getBoundingClientRect = function() {
            return { width: 1000, height: 800, left: 0, right: 1000, top: 0, bottom: 800 };
        };

        context.container(container);

        panesEl = overMap
            .append('div')
            .attr('class', 'map-panes');
    });

    afterEach(function() {
        container.remove();
    });

    it('renders a pane-resizer and resizes width on drag and resets on dblclick', function() {
        var pane = uiPane('background', context)
            .label(function(sel) { sel.text('Background'); });

        pane.renderPane(panesEl);

        var paneNode = pane.selection().node();
        paneNode.getBoundingClientRect = function() {
            return { width: 400, height: 800, left: 600, right: 1000, top: 0, bottom: 800 };
        };

        var resizer = pane.selection().select('.pane-resizer');
        expect(resizer.empty()).toBe(false);

        var eventPrefix = 'PointerEvent' in window ? 'pointer' : 'mouse';

        resizer.node().dispatchEvent(new MouseEvent(eventPrefix + 'down', {
            bubbles: true,
            button: 0,
            clientX: 600
        }));

        expect(resizer.classed('dragging')).toBe(true);

        // Dragging left by 100px increases width from 400px to 500px
        window.dispatchEvent(new MouseEvent(eventPrefix + 'move', {
            bubbles: true,
            clientX: 500
        }));
        expect(pane.selection().style('width')).toEqual('500px');
        expect(onResizeSpy).toHaveBeenCalled();

        // Dragging far right clamps to minWidth (220px)
        window.dispatchEvent(new MouseEvent(eventPrefix + 'move', {
            bubbles: true,
            clientX: 950
        }));
        expect(pane.selection().style('width')).toEqual('220px');

        window.dispatchEvent(new MouseEvent(eventPrefix + 'up', {
            bubbles: true
        }));
        expect(resizer.classed('dragging')).toBe(false);

        // Double-click resets inline width back to CSS default
        resizer.node().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        expect(paneNode.style.width).toEqual('');
    });
});
