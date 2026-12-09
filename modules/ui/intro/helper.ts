import type { coreContext } from '../../core';
import { t, localizer, type ReplacementsHTML } from '../../core/localizer';
import { geoSphericalDistance, geoVecNormalizedDot } from '../../geo';
import type { Vec2 } from '../../geo/vector';
import type { OsmEntity } from '../../osm';
import { uiCmd } from '../cmd';

export function pointBox(loc: Vec2, context: coreContext) {
    var rect = context.surfaceRect();
    var point = context.curtainProjection(loc);
    return {
        left: point[0] + rect.left - 40,
        top: point[1] + rect.top - 60,
        width: 80,
        height: 90
    };
}

interface Box {
    left: number;
    top: number;
    width?: number;
    height?: number;
}

export function pad(locOrBox: Vec2 | Box, padding: number, context: coreContext): Box {
    var box: Box;
    if (locOrBox instanceof Array) {
        var rect = context.surfaceRect();
        var point = context.curtainProjection(locOrBox);
        box = {
            left: point[0] + rect.left,
            top: point[1] + rect.top
        };
    } else {
        box = locOrBox;
    }

    return {
        left: box.left - padding,
        top: box.top - padding,
        width: (box.width || 0) + 2 * padding,
        height: (box.width || 0) + 2 * padding
    };
}


export function icon(name: string, svgklass?: string, useklass?: string) {
    return '<svg class="icon ' + (svgklass || '') + '">' +
         '<use xlink:href="' + name + '"' +
         (useklass ? ' class="' + useklass + '"' : '') + '></use></svg>';
}

var helpStringReplacements: ReplacementsHTML;

// Returns the localized HTML element for `id` with a standardized set of icon, key, and
// label replacements suitable for tutorials and documentation. Optionally supplemented
// with custom `replacements`
export function helpHtml(id: string, replacements?: ReplacementsHTML) {
    // only load these the first time
    if (!helpStringReplacements) {
        /* eslint-disable sort-keys */
        helpStringReplacements = {
        // insert icons corresponding to various UI elements
        point_icon: icon('#iD-icon-point', 'inline'),
        line_icon: icon('#iD-icon-line', 'inline'),
        area_icon: icon('#iD-icon-area', 'inline'),
        note_icon: icon('#iD-icon-note', 'inline add-note'),
        plus: icon('#iD-icon-plus', 'inline'),
        minus: icon('#iD-icon-minus', 'inline'),
        layers_icon: icon('#iD-icon-layers', 'inline'),
        data_icon: icon('#iD-icon-data', 'inline'),
        inspect: icon('#iD-icon-inspect', 'inline'),
        help_icon: icon('#iD-icon-help', 'inline'),
        undo_icon: icon(localizer.textDirection() === 'rtl' ? '#iD-icon-redo' : '#iD-icon-undo', 'inline'),
        redo_icon: icon(localizer.textDirection() === 'rtl' ? '#iD-icon-undo' : '#iD-icon-redo', 'inline'),
        save_icon: icon('#iD-icon-save', 'inline'),

        // operation icons
        circularize_icon: icon('#iD-operation-circularize', 'inline operation'),
        continue_icon: icon('#iD-operation-continue', 'inline operation'),
        copy_icon: icon('#iD-operation-copy', 'inline operation'),
        delete_icon: icon('#iD-operation-delete', 'inline operation'),
        disconnect_icon: icon('#iD-operation-disconnect', 'inline operation'),
        downgrade_icon: icon('#iD-operation-downgrade', 'inline operation'),
        extract_icon: icon('#iD-operation-extract', 'inline operation'),
        merge_icon: icon('#iD-operation-merge', 'inline operation'),
        move_icon: icon('#iD-operation-move', 'inline operation'),
        orthogonalize_icon: icon('#iD-operation-orthogonalize', 'inline operation'),
        paste_icon: icon('#iD-operation-paste', 'inline operation'),
        reflect_long_icon: icon('#iD-operation-reflect-long', 'inline operation'),
        reflect_short_icon: icon('#iD-operation-reflect-short', 'inline operation'),
        reverse_icon: icon('#iD-operation-reverse', 'inline operation'),
        rotate_icon: icon('#iD-operation-rotate', 'inline operation'),
        split_icon: icon('#iD-operation-split', 'inline operation'),
        straighten_icon: icon('#iD-operation-straighten', 'inline operation'),

        // interaction icons
        leftclick: icon('#iD-walkthrough-mouse-left', 'inline operation'),
        rightclick: icon('#iD-walkthrough-mouse-right', 'inline operation'),
        mousewheel_icon: icon('#iD-walkthrough-mousewheel', 'inline operation'),
        tap_icon: icon('#iD-walkthrough-tap', 'inline operation'),
        doubletap_icon: icon('#iD-walkthrough-doubletap', 'inline operation'),
        longpress_icon: icon('#iD-walkthrough-longpress', 'inline operation'),
        touchdrag_icon: icon('#iD-walkthrough-touchdrag', 'inline operation'),
        pinch_icon: icon('#iD-walkthrough-pinch-apart', 'inline operation'),

        // insert keys; may be localized and platform-dependent
        shift: uiCmd.display('⇧'),
        alt: uiCmd.display('⌥'),
        return: uiCmd.display('↵'),
        esc: localizer.t_html('shortcuts.key.esc'),
        space: localizer.t_html('shortcuts.key.space'),
        add_note_key: localizer.t_html('modes.add_note.key'),
        help_key: localizer.t_html('help.key'),
        shortcuts_key: localizer.t_html('shortcuts.toggle.key'),

        // reference localized UI labels directly so that they'll always match
        save: localizer.t_html('save.title'),
        undo: localizer.t_html('undo.title'),
        redo: localizer.t_html('redo.title'),
        upload: localizer.t_html('commit.save'),
        point: localizer.t_html('modes.add_point.title'),
        line: localizer.t_html('modes.add_line.title'),
        area: localizer.t_html('modes.add_area.title'),
        note: localizer.t_html('modes.add_note.label'),

        circularize: localizer.t_html('operations.circularize.title'),
        continue: localizer.t_html('operations.continue.title'),
        copy: localizer.t_html('operations.copy.title'),
        delete: localizer.t_html('operations.delete.title'),
        disconnect: localizer.t_html('operations.disconnect.title'),
        downgrade: localizer.t_html('operations.downgrade.title'),
        extract: localizer.t_html('operations.extract.title'),
        merge: localizer.t_html('operations.merge.title'),
        move: localizer.t_html('operations.move.title'),
        orthogonalize: localizer.t_html('operations.orthogonalize.title'),
        paste: localizer.t_html('operations.paste.title'),
        reflect_long: localizer.t_html('operations.reflect.title.long'),
        reflect_short: localizer.t_html('operations.reflect.title.short'),
        reverse: localizer.t_html('operations.reverse.title'),
        rotate: localizer.t_html('operations.rotate.title'),
        split: localizer.t_html('operations.split.title'),
        straighten: localizer.t_html('operations.straighten.title'),

        map_data: localizer.t_html('map_data.title'),
        osm_notes: localizer.t_html('map_data.layers.notes.title'),
        fields: localizer.t_html('inspector.fields'),
        tags: localizer.t_html('inspector.tags'),
        relations: localizer.t_html('inspector.relations'),
        new_relation: localizer.t_html('inspector.new_relation'),
        turn_restrictions: localizer.t_html('_tagging.presets.fields.restrictions.label'),
        background_settings: localizer.t_html('background.description'),
        imagery_offset: localizer.t_html('background.fix_misalignment'),
        start_the_walkthrough: localizer.t_html('splash.walkthrough'),
        help: localizer.t_html('help.title'),
        ok: localizer.t_html('intro.ok')
        };
        /* eslint-enable sort-keys */
        for (var key in helpStringReplacements) {
            helpStringReplacements[key] = { html: helpStringReplacements[key] as string };
        }
    }

    var reps;
    if (replacements) {
        reps = Object.assign(replacements, helpStringReplacements);
    } else {
        reps = helpStringReplacements;
    }

    return localizer.t_html(id, reps)
         // use keyboard key styling for shortcuts
        .replace(/\`(.*?)\`/g, '<kbd>$1</kbd>');
}


function slugify(text: string) {
    return text.toString().toLowerCase()
        .replace(/\s+/g, '-')           // Replace spaces with -
        .replace(/[^\w\-]+/g, '')       // Remove all non-word chars
        .replace(/\-\-+/g, '-')         // Replace multiple - with single -
        .replace(/^-+/, '')             // Trim - from start of text
        .replace(/-+$/, '');            // Trim - from end of text
}


// console warning for missing walkthrough names
export var missingStrings: Record<string, string> = {};
function checkKey(key: string, text: string) {
    if (t(key, { default: undefined}) === undefined) {
        if (missingStrings.hasOwnProperty(key)) return;  // warn once
        missingStrings[key] = text;
        var missing = key + ': ' + text;
        if (typeof console !== 'undefined') console.log(missing); // eslint-disable-line
    }
}


export function localize(obj: UnReadonly<OsmEntity>) {
    var key;

    // Assign name if entity has one..
    var name = obj.tags && obj.tags.name;
    if (name) {
        key = 'intro.graph.name.' + slugify(name);
        obj.tags.name = t(key, { default: name });
        checkKey(key, name);
    }

    // Assign street name if entity has one..
    var street = obj.tags && obj.tags['addr:street'];
    if (street) {
        key = 'intro.graph.name.' + slugify(street);
        obj.tags['addr:street'] = t(key, { default: street });
        checkKey(key, street);

        // Add address details common across walkthrough..
        var addrTags = [
            'block_number', 'city', 'county', 'district', 'hamlet', 'neighbourhood',
            'postcode', 'province', 'quarter', 'state', 'subdistrict', 'suburb'
        ];
        addrTags.forEach(function(k) {
            var key = 'intro.graph.' + k;
            var tag = 'addr:' + k;
            var val = obj.tags && obj.tags[tag];
            var str = t(key, { default: val });

            if (str) {
                if (str.match(/^<.*>$/) !== null) {
                    delete obj.tags[tag];
                } else {
                    obj.tags[tag] = str;
                }
            }
        });
    }

    return obj;
}


// Used to detect squareness.. some duplicataion of code from actionOrthogonalize.
export function isMostlySquare(points: Vec2[]) {
    // note: uses 15 here instead of the 12 from actionOrthogonalize because
    // actionOrthogonalize can actually straighten some larger angles as it iterates
    var threshold = 15; // degrees within right or straight
    var lowerBound = Math.cos((90 - threshold) * Math.PI / 180);  // near right
    var upperBound = Math.cos(threshold * Math.PI / 180);         // near straight

    for (var i = 0; i < points.length; i++) {
        var a = points[(i - 1 + points.length) % points.length];
        var origin = points[i];
        var b = points[(i + 1) % points.length];

        var dotp = geoVecNormalizedDot(a, b, origin);
        var mag = Math.abs(dotp);
        if (mag > lowerBound && mag < upperBound) {
            return false;
        }
    }

    return true;
}


export function selectMenuItem(context: coreContext, operation: string) {
    return context.container().select('.edit-menu .edit-menu-item-' + operation);
}


export function transitionTime(point1: Vec2, point2: Vec2) {
    var distance = geoSphericalDistance(point1, point2);
    if (distance === 0) {
        return 0;
    } else if (distance < 80) {
        return 500;
    } else {
        return 1000;
    }
}
