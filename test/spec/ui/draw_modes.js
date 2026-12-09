import { select as d3_select } from 'd3-selection';
import { uiToolDrawModes } from '../../../modules/ui/tools/modes';

describe('iD.uiToolDrawModes', function() {
    var context, container, currentMode, onEnter;

    beforeEach(function() {
        currentMode = { id: 'browse' };
        context = iD.coreContext().init();
        context.editable = function() { return true; };
        context.mode = function() { return currentMode; };
        context.on = function(ev, fn) {
            if (ev === 'enter.modes') onEnter = fn;
            return context;
        };
        context.ui = function() {
            return {
                checkOverflow: vi.fn(),
                sidebar: { hover: vi.fn() }
            };
        };

        container = d3_select('body')
            .append('div')
            .attr('class', 'ideditor');
        container.append('div').attr('class', 'top-toolbar');
        context.container(container);

        var tool = uiToolDrawModes(context);
        container.call(tool.render);
    });

    afterEach(function() {
        container.remove();
    });

    it('shows finish button while drawing and calls mode.finish() on click', function() {
        expect(container.select('button.finish-drawing-button').empty()).toBe(true);

        var finishSpy = vi.fn();
        currentMode = { id: 'draw-line', button: 'line', finish: finishSpy };
        onEnter();

        var finishBtn = container.select('button.finish-drawing-button');
        expect(finishBtn.empty()).toBe(false);

        finishBtn.node().dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(finishSpy).toHaveBeenCalledTimes(1);

        currentMode = { id: 'browse' };
        onEnter();
        expect(container.select('button.finish-drawing-button').empty()).toBe(true);
    });
});
