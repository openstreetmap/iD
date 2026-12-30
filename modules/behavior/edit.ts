import type { coreContext } from '../core';
import type { Behaviour } from '../core/context';

export function behaviorEdit(context: coreContext) {

    const behavior: Behaviour = function behavior() {
        context.map()
            .minzoom(context.minEditableZoom());
    };


    behavior.off = function() {
        context.map()
            .minzoom(0);
    };

    return behavior;
}
