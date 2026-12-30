import { t } from '../core/localizer';
import { behaviorDraw } from '../behavior/draw';
import { modeBrowse } from './browse';
import { modeSelectNote } from './select_note';
import { osmNote } from '../osm';
import { services } from '../services';
import { utilIsDrawing } from '../util/util';
import type { coreContext } from '../core';
import type { Vec2 } from '../geo/vector';
import type { Mode } from '../core/context';


export function modeAddNote(context: coreContext) {
    const mode: Mode = function() {};
    mode.id = 'add-note';
    mode.button = 'note';
    mode.description = t.append('modes.add_note.description');
    mode.key = t('modes.add_note.key');

    var behavior = behaviorDraw(context)
        .on('click', add)
        .on('cancel', cancel)
        .on('finish', cancel);


    function add(loc: Vec2) {
        var osm = services.osm;
        if (!osm) return;

        var note = new osmNote({ loc: loc, status: 'open', comments: [] });
        osm.replaceNote(note);

        // force a reraw (there is no history change that would otherwise do this)
        context.map().pan([0,0]);

        context
            .selectedNoteID(note.id)
            .enter(modeSelectNote(context, note.id).newFeature(true));
    }


    function cancel() {
        context.enter(modeBrowse(context));
    }

    mode.disabled = () => utilIsDrawing(context.mode().id);

    mode.enter = function() {
        context.install(behavior);
    };


    mode.exit = function() {
        context.uninstall(behavior);
    };


    return mode;
}
