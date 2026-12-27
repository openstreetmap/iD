import { select as d3_select } from 'd3-selection';
import 'd3-transition';
import { behaviorBreathe } from '../../../modules/behavior/breathe.js';

describe('behaviorBreathe', function() {
    let surface;
    let shadow;
    let style;
    let behavior;
    let motionQuery;

    function setReducedMotion(matches) {
        motionQuery.matches = matches;
        motionQuery.dispatchEvent(new Event('change'));
    }

    beforeEach(function() {
        motionQuery = new EventTarget();
        motionQuery.matches = false;
        vi.stubGlobal('matchMedia', vi.fn(() => motionQuery));

        style = d3_select('head').append('style')
            .text('.selected.shadow { stroke-opacity: 0.7; stroke-width: 16px; }');
        surface = d3_select('body').append('svg');
        shadow = surface.append('path')
            .attr('class', 'selected shadow')
            .datum({ id: 'w1' });
        behavior = behaviorBreathe();
    });

    afterEach(function() {
        behavior.off();
        surface.remove();
        style.remove();
        vi.unstubAllGlobals();
    });

    it('keeps a static selection highlight when reduced motion is enabled', async function() {
        setReducedMotion(true);
        surface.call(behavior);
        behavior.restartIfNeeded(surface);
        await new Promise(resolve => { setTimeout(resolve, 100); });

        expect(window.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
        expect(shadow.node().style.strokeOpacity).toBe('');
        expect(shadow.style('stroke-opacity')).toBe('0.7');
        expect(shadow.style('stroke-width')).toBe('16px');
    });

    it('stops and resets an active pulse when the preference changes', async function() {
        surface.call(behavior);
        await vi.waitFor(() => expect(shadow.node().style.strokeOpacity).not.toBe(''));

        setReducedMotion(true);
        expect(shadow.node().style.strokeOpacity).toBe('');
        expect(shadow.style('stroke-opacity')).toBe('0.7');
        await new Promise(resolve => { setTimeout(resolve, 100); });
        expect(shadow.node().style.strokeOpacity).toBe('');
    });

    it('resumes pulsing when the preference is disabled and stops on off', async function() {
        setReducedMotion(true);
        surface.call(behavior);
        setReducedMotion(false);
        await vi.waitFor(() => expect(shadow.node().style.strokeOpacity).not.toBe(''));

        behavior.off();
        setReducedMotion(true);
        setReducedMotion(false);
        await new Promise(resolve => { setTimeout(resolve, 100); });
        expect(shadow.node().style.strokeOpacity).toBe('');
    });

    it('preserves pulsing in environments without matchMedia', async function() {
        vi.stubGlobal('matchMedia', undefined);
        surface.call(behavior);
        await vi.waitFor(() => expect(shadow.node().style.strokeOpacity).not.toBe(''));
    });
});
