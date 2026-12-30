import {
    select as d3_select
} from 'd3-selection';

import { t } from '../core/localizer';

import { actionMove, type MoveCache } from '../actions/move';
import { actionNoop } from '../actions/noop';
import { behaviorEdit } from '../behavior/edit';
import { geoVecLength, geoVecSubtract, type Vec2 } from '../geo/vector';
import { geoViewportEdge } from '../geo/geom';
import { modeBrowse } from './browse';
import { modeSelect } from './select';
import { utilKeybinding } from '../util';
import { utilFastMouse } from '../util/util';


import { operationCircularize } from '../operations/circularize';
import { operationDelete } from '../operations/delete';
import { operationOrthogonalize } from '../operations/orthogonalize';
import { operationReflectLong, operationReflectShort } from '../operations/reflect';
import { operationRotate } from '../operations/rotate';
import { getSet } from '../util/class';
import type { coreContext, coreGraph } from '../core';
import type { Behaviour, Mode } from '../core/context';
import type { EntityId } from '../osm';
import type { Action } from '../core/history';

export interface modeMove extends Mode {
    annotation(newValue: string): this;
}

export function modeMove(context: coreContext, entityIDs: EntityId[], baseGraph?: coreGraph) {

    var _tolerancePx = 4; // see also behaviorDrag, behaviorSelect, modeRotate

    const mode: modeMove = function() {};
    mode.id = 'move';
    mode.button = 'browse';

    var keybinding = utilKeybinding('move');
    var behaviors: Behaviour[] = [
        behaviorEdit(context),
        operationCircularize(context, entityIDs).behavior,
        operationDelete(context, entityIDs).behavior,
        operationOrthogonalize(context, entityIDs).behavior,
        operationReflectLong(context, entityIDs).behavior,
        operationReflectShort(context, entityIDs).behavior,
        operationRotate(context, entityIDs).behavior
    ];
    var annotation = entityIDs.length === 1 ?
        t('operations.move.annotation.' + context.graph().geometry(entityIDs[0])) :
        t('operations.move.annotation.feature', { n: entityIDs.length });

    var _prevGraph: coreGraph | null;
    var _cache: MoveCache;
    var _origMouseCoords: Vec2;
    var _nudgeInterval: number | null;

    // use pointer events on supported platforms; fallback to mouse events
    const _pointerPrefix = 'PointerEvent' in window ? 'pointer' : 'mouse';


    function doMove(nudge?: Vec2) {
        nudge = nudge || [0, 0];

        let fn: (action: Action) => void;
        if (_prevGraph !== context.graph()) {
            _cache = {} as MoveCache;
            _origMouseCoords = context.map().mouseCoordinates();
            fn = context.perform;
        } else {
            fn = action => {
                context.pop();
                context.perform(action);
            };
        }

        const currMouseCoords = context.map().mouseCoordinates();
        const currMouse = context.projection(currMouseCoords);
        const origMouse = context.projection(_origMouseCoords);
        const delta = geoVecSubtract(geoVecSubtract(currMouse, origMouse), nudge);

        fn(actionMove(entityIDs, delta, context.projection, _cache));
        _prevGraph = context.graph();
    }


    function startNudge(nudge: Vec2) {
        if (_nudgeInterval) window.clearInterval(_nudgeInterval);
        _nudgeInterval = window.setInterval(function() {
            context.map().pan(nudge);
            doMove(nudge);
        }, 50);
    }


    function stopNudge() {
        if (_nudgeInterval) {
            window.clearInterval(_nudgeInterval);
            _nudgeInterval = null;
        }
    }


    function move() {
        doMove();
        var nudge = geoViewportEdge(context.map().mouse(), context.map().dimensions());
        if (nudge) {
            startNudge(nudge);
        } else {
            stopNudge();
        }
    }


    function finish(d3_event: KeyboardEvent) {
        d3_event.stopPropagation();
        context.replace(actionNoop(), annotation);
        context.enter(modeSelect(context, entityIDs));
        stopNudge();
    }


    function cancel() {
        if (baseGraph) {
            while (context.graph() !== baseGraph) context.pop();  // reset to baseGraph
            context.enter(modeBrowse(context));
        } else {
            if (_prevGraph) context.pop();   // remove the move
            context.enter(modeSelect(context, entityIDs));
        }
        stopNudge();
    }


    function undone() {
        context.enter(modeBrowse(context));
    }


    mode.enter = function() {
        _origMouseCoords = context.map().mouseCoordinates();
        _prevGraph = null;
        _cache = {} as MoveCache;

        context.features().forceVisible(entityIDs);

        behaviors.forEach(context.install);

        var downEvent: MouseEvent | PointerEvent | null;

        context.surface()
            .on(_pointerPrefix + 'down.modeMove', function(d3_event) {
                downEvent = d3_event;
            });

        d3_select(window)
            .on(_pointerPrefix + 'move.modeMove', move, true)
            .on(_pointerPrefix + 'up.modeMove', function(d3_event) {
                if (!downEvent) return;
                var mapNode = context.container().select<HTMLDivElement>('.main-map').node()!;
                var pointGetter = utilFastMouse(mapNode);
                var p1 = pointGetter(downEvent);
                var p2 = pointGetter(d3_event);
                var dist = geoVecLength(p1, p2);

                if (dist <= _tolerancePx) finish(d3_event);
                downEvent = null;
            }, true);

        context.history()
            .on('undone.modeMove', undone);

        keybinding
            .on('⎋', cancel)
            .on('↩', finish);

        d3_select(document)
            .call(keybinding);
    };


    mode.exit = function() {
        stopNudge();

        behaviors.forEach(function(behavior) {
            context.uninstall(behavior);
        });

        context.surface()
            .on(_pointerPrefix + 'down.modeMove', null);

        d3_select(window)
            .on(_pointerPrefix + 'move.modeMove', null)
            .on(_pointerPrefix + 'up.modeMove', null);

        context.history()
            .on('undone.modeMove', null);

        d3_select(document)
            .call(keybinding.unbind);

        context.features().forceVisible([]);
    };


    mode.selectedIDs = getSet(mode, () => entityIDs, () => {
        // no assign
    });


    mode.annotation = function(_annotation) {
        annotation = _annotation;
        return mode;
    };


    return mode;
}
