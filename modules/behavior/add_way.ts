// @ts-nocheck -- will be converted in the next PR
import { dispatch as d3_dispatch } from 'd3-dispatch';

import { behaviorDraw } from './draw';
import { modeBrowse } from '../modes/browse';
import { utilBindDispatch } from '../util/rebind';


export function behaviorAddWay(context) {
    var dispatch = d3_dispatch('start', 'startFromWay', 'startFromNode');
    var draw = behaviorDraw(context);

    function behavior(surface) {
        draw.on('click', function() { dispatch.apply('start', this, arguments); })
            .on('clickWay', function() { dispatch.apply('startFromWay', this, arguments); })
            .on('clickNode', function() { dispatch.apply('startFromNode', this, arguments); })
            .on('cancel', behavior.cancel)
            .on('finish', behavior.cancel);

        context.map()
            .dblclickZoomEnable(false);

        surface.call(draw);
    }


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
