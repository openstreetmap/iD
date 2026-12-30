import { services } from '../services';
import { actionNoop } from '../actions/noop';
import { behaviorDrag } from '../behavior/drag';
import { behaviorEdit } from '../behavior/edit';
import { geoVecSubtract, geoViewportEdge } from '../geo';
import { modeSelectNote } from './select_note';
import type { coreContext } from '../core';
import type { Mode } from '../core/context';
import type { osmNote } from '../osm';
import type { Vec2 } from '../geo/vector';

export interface modeDragNote extends Mode {
    behavior: behaviorDrag<osmNote>;
}


export function modeDragNote(context: coreContext) {
    const mode: modeDragNote = function() {};
    mode.id = 'drag-note';
    mode.button = 'browse';

    var edit = behaviorEdit(context);

    var _nudgeInterval: number | null;
    var _lastLoc: Vec2;
    var _note: osmNote;    // most current note.. dragged note may have stale datum.


    function startNudge(d3_event: PointerEvent, nudge: Vec2) {
        if (_nudgeInterval) window.clearInterval(_nudgeInterval);
        _nudgeInterval = window.setInterval(function() {
            context.map().pan(nudge);
            doMove(d3_event, nudge);
        }, 50);
    }


    function stopNudge() {
        if (_nudgeInterval) {
            window.clearInterval(_nudgeInterval);
            _nudgeInterval = null;
        }
    }


    function origin(note: osmNote) {
        return context.projection(note.loc);
    }


    function start(d3_event: PointerEvent, note: osmNote) {
        _note = note;
        var osm = services.osm;
        if (osm) {
            // Get latest note from cache.. The marker may have a stale datum bound to it
            // and dragging it around can sometimes delete the users note comment.
            _note = osm.getNote(_note.id);
        }

        context.surface().selectAll('.note-' + _note.id)
            .classed('active', true);

        context.perform(actionNoop());
        context.enter(mode);
        context.selectedNoteID(_note.id);
    }


    function move(d3_event: PointerEvent, entity: osmNote, point: Vec2) {
        d3_event.stopPropagation();
        _lastLoc = context.projection.invert(point);

        doMove(d3_event);
        var nudge = geoViewportEdge(point, context.map().dimensions());
        if (nudge) {
            startNudge(d3_event, nudge);
        } else {
            stopNudge();
        }
    }


    function doMove(d3_event: PointerEvent, nudge?: Vec2) {
        nudge = nudge || [0, 0];

        var currPoint = context.projection(_lastLoc);
        var currMouse = geoVecSubtract(currPoint, nudge);
        var loc = context.projection.invert(currMouse);

        _note = _note.move(loc);

        var osm = services.osm;
        if (osm) {
            osm.replaceNote(_note);  // update note cache
        }

        context.replace(actionNoop());   // trigger redraw
    }


    function end() {
        context.replace(actionNoop());   // trigger redraw

        context
            .selectedNoteID(_note.id)
            .enter(modeSelectNote(context, _note.id));
    }


    var drag = behaviorDrag<osmNote>()
        .selector('.layer-touch.markers .target.note.new')
        .surface(context.container().select<HTMLDivElement>('.main-map').node()!)
        .origin(origin)
        .on('start', start)
        .on('move', move)
        .on('end', end);


    mode.enter = function() {
        context.install(edit);
    };


    mode.exit = function() {
        context.ui().sidebar.hover.cancel();
        context.uninstall(edit);

        context.surface()
            .selectAll('.active')
            .classed('active', false);

        stopNudge();
    };

    mode.behavior = drag;

    return mode;
}
