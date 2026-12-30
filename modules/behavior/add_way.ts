import { dispatch as d3_dispatch } from 'd3-dispatch';

import { behaviorDraw } from './draw';
import { modeBrowse } from '../modes/browse';
import { utilBindDispatch, type On } from '../util/rebind';
import type { Behaviour, coreContext } from '../core/context';

type EventMap = {
    start: behaviorDraw.EventMap['click'];
    startFromWay: behaviorDraw.EventMap['clickWay'];
    startFromNode: behaviorDraw.EventMap['clickNode'];
};

interface behaviorAddWay extends Behaviour {
    on: On<this, EventMap>;
    cancel(): void;
}


export function behaviorAddWay(context: coreContext) {
    var dispatch = d3_dispatch<behaviorAddWay, EventMap>('start', 'startFromWay', 'startFromNode');
    var draw = behaviorDraw(context);

    const behavior: behaviorAddWay = function(surface) {
        draw.on('click', (...args) => dispatch.apply('start', this, args))
            .on('clickWay', (...args) => dispatch.apply('startFromWay', this, args))
            .on('clickNode', (...args) => dispatch.apply('startFromNode', this, args))
            .on('cancel', behavior.cancel)
            .on('finish', behavior.cancel);

        context.map()
            .dblclickZoomEnable(false);

        surface.call(draw);
    };


    behavior.off = function(surface) {
        surface.call(draw.off);
        context.map().dblclickZoomEnable(true);
    };


    behavior.cancel = function() {
        context.enter(modeBrowse(context));
    };


    behavior.on = utilBindDispatch(behavior, dispatch);
    return behavior;
}
