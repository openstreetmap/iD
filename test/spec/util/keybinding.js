import { fn } from '@vitest/spy';
import { select as d3_select } from 'd3-selection';

describe('iD.utilKeybinding', function() {
    var keybinding, spy, input;

    beforeEach(function () {
        keybinding = iD.utilKeybinding('keybinding-test');
        spy = fn();
        input = d3_select('body')
            .append('input');
    });

    afterEach(function () {
        d3_select(document).call(keybinding.unbind);
        input.remove();
    });

    describe('#on', function () {
        it('returns self', function () {
            expect(keybinding.on('a', spy)).toEqual(keybinding);
        });

        it('adds a binding for the specified bare key', function () {
            d3_select(document).call(keybinding.on('A', spy));

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', metaKey: true }));
            expect(spy).not.toHaveBeenCalled();

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            expect(spy).toHaveBeenCalledOnce();
        });

        it('adds a binding for the specified key combination', function () {
            d3_select(document).call(keybinding.on('⌘+A', spy));

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            expect(spy).not.toHaveBeenCalled();

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', metaKey: true }));
            expect(spy).toHaveBeenCalledOnce();
        });

        it('matches the binding even when shift is present', function () {
            d3_select(document).call(keybinding.on('A', spy));

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', shiftKey: true }));
            expect(spy).toHaveBeenCalledOnce();
        });

        it('matches shifted bindings before unshifted bindings', function () {
            const spy2 = fn();
            d3_select(document).call(keybinding.on('A', spy2));
            d3_select(document).call(keybinding.on('⇧A', spy));

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', shiftKey: true }));
            expect(spy).toHaveBeenCalledOnce();
            expect(spy2).not.toHaveBeenCalled();
        });

        it('ignores alt and control if both are present (e.g. as AltGr) #4096', function () {
            d3_select(document).call(keybinding.on('A', spy));

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', altKey: true, ctrlKey: true }));
            expect(spy).toHaveBeenCalledOnce();
        });

        it('adds multiple bindings given an array of keys', function () {
            d3_select(document).call(keybinding.on(['A','B'], spy));

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            expect(spy).toHaveBeenCalledOnce();

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }));
            expect(spy).toHaveBeenCalledTimes(2);
        });

        it('does not dispatch when focus is in input elements by default', function () {
            d3_select(document).call(keybinding.on('A', spy));

            input.node().dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            expect(spy).not.toHaveBeenCalled();
        });

        it('dispatches modified character shortcuts from radio inputs', function () {
            input.attr('type', 'radio');
            input.node().focus();
            d3_select(document).call(keybinding.on(['Alt+W', 'Ctrl+B', '⌘+B'], spy));

            for (const options of [
                { key: 'w', altKey: true },
                { key: '∑', keyCode: 87, altKey: true },
                { key: 'b', ctrlKey: true },
                { key: 'b', metaKey: true }
            ]) {
                input.node().dispatchEvent(new KeyboardEvent('keydown', { ...options, bubbles: true }));
            }
            expect(spy).toHaveBeenCalledTimes(4);
        });

        it('keeps native radio navigation and activation keys available', function () {
            input.attr('type', 'radio');
            input.node().focus();
            d3_select(document).call(keybinding.on(['←', 'space', 'Alt+←', 'W'], spy));

            for (const [key, altKey] of [['ArrowLeft', false], [' ', false], ['ArrowLeft', true], ['w', false]]) {
                input.node().dispatchEvent(new KeyboardEvent('keydown', { key, altKey, bubbles: true }));
            }
            expect(spy).not.toHaveBeenCalled();
        });

        it('does not dispatch modified character shortcuts from text inputs', function () {
            input.node().focus();
            d3_select(document).call(keybinding.on('Alt+W', spy));

            input.node().dispatchEvent(new KeyboardEvent('keydown', {
                key: 'w', altKey: true, bubbles: true
            }));
            expect(spy).not.toHaveBeenCalled();
        });

        it('does not interpret AltGr as a global shortcut on radio inputs', function () {
            input.attr('type', 'radio');
            input.node().focus();
            d3_select(document).call(keybinding.on('W', spy));

            input.node().dispatchEvent(new KeyboardEvent('keydown', {
                key: 'w', altKey: true, ctrlKey: true, bubbles: true
            }));
            expect(spy).not.toHaveBeenCalled();
        });

        it('dispatches when focus is in input elements when the capture flag was passed', function () {
            d3_select(document).call(keybinding.on('A', spy, true));

            input.node().dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            expect(spy).toHaveBeenCalledOnce();
        });

        it('resets bindings when keybinding.unbind is called', function () {
            d3_select(document).call(keybinding.on('A', spy));
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            expect(spy).toHaveBeenCalledOnce();

            const spy2 = fn();
            d3_select(document).call(keybinding.unbind);
            d3_select(document).call(keybinding.on('A', spy2));
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
            expect(spy2).toHaveBeenCalledOnce();
        });

    });
});
