import { select as d3_select } from 'd3-selection';

import { uiToolDrawModes } from '../../../modules/ui/tools/modes';
import { uiToolNotes } from '../../../modules/ui/tools/notes';


describe('iD.uiTools', function() {
    let context, container, flash, notesLayer;

    function press(key) {
        document.dispatchEvent(new KeyboardEvent('keydown', {
            key: key,
            bubbles: true,
            cancelable: true
        }));
    }

    beforeEach(function() {
        container = d3_select('body').append('div');
        context = iD.coreContext().assetPath('../dist/').init().container(container);
        context.enter({ id: 'browse', enter: function() {}, exit: function() {} });

        context.map().zoom(context.minEditableZoom() - 1);
        context.map().editableDataEnabled = function(skipZoomCheck) {
            return !!skipZoomCheck;
        };
        context.map().notesEditable = function() {
            return false;
        };
        notesLayer = context.layers().layer('notes');
        notesLayer.enabled(true);

        flash = vi.fn();
        flash.duration = function() { return flash; };
        flash.iconName = function() { return flash; };
        flash.label = function() { return flash; };
        context.ui().flash = flash;

        uiToolDrawModes(context);
        uiToolNotes(context);
    });

    afterEach(function() {
        context.keybinding().unbind();
        container.remove();
    });

    it('warns when add-feature shortcuts are pressed below editable zoom', function() {
        ['1', '2', '3'].forEach(press);

        expect(flash).toHaveBeenCalledTimes(3);
    });

    it('warns when the add-note shortcut is pressed below editable zoom', function() {
        press('n');

        expect(flash).toHaveBeenCalledOnce();
    });

    it('does not show the zoom warning when feature editing is otherwise disabled', function() {
        context.map().editableDataEnabled = function() { return false; };
        press('1');

        expect(flash).not.toHaveBeenCalled();
    });

    it('does not show the zoom warning when notes are disabled', function() {
        notesLayer.enabled(false);
        press('n');

        expect(flash).not.toHaveBeenCalled();
    });
});
