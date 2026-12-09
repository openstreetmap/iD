import { presetManager } from '../presets';
import { presetFavorites } from '../core/preset_favorites';
import { modeAddPoint, modeAddLine, modeAddArea, modeBrowse } from '../modes';
import { actionChangePreset } from '../actions';
import { t } from '../core/localizer';
import type { Geometry } from '@openstreetmap/id-tagging-schema';

/**
 * Time to type the next character of a longer shortcut, in milliseconds. When a shortcut
 * is also the start of a longer one (`8` and `89`), it runs once this time has passed.
 */
const NEXT_KEY_DELAY_MS = 500;

/** Drawing mode of each preset geometry that can be drawn; a vertex is drawn as a point. */
const DRAWING_MODES = {
    point: { kind: 'point', mode: modeAddPoint },
    vertex: { kind: 'point', mode: modeAddPoint },
    line: { kind: 'line', mode: modeAddLine },
    area: { kind: 'area', mode: modeAddArea }
} as const;

type Preset = ReturnType<typeof presetManager.item>;

/** Whether a preset can be applied to a feature of this geometry. A point preset fits a vertex. */
function presetFitsGeometry(preset: NonNullable<Preset>, geometry: Geometry) {
    return preset.matchGeometry(geometry) || (geometry === 'vertex' && preset.matchGeometry('point'));
}

function isTextInput(target: EventTarget | null) {
    const element = target as HTMLElement | null;
    return !!element && (
        element.tagName === 'INPUT' ||
        element.tagName === 'TEXTAREA' ||
        element.tagName === 'SELECT' ||
        element.isContentEditable
    );
}

/**
 * Keyboard shortcuts of the favorite presets (see `presetFavorites`). Typing a shortcut on
 * the map starts drawing its preset, or applies the preset to the selected features that
 * have a compatible geometry.
 *
 * A shortcut is made of digits, possibly followed by letters (`8a`). Keys are captured only
 * while they can still form a shortcut, so the other keyboard shortcuts keep working: after
 * `8`, `m` still moves the selection unless a shortcut starts with `8m`. A single digit that
 * only starts longer shortcuts (`1` of `12`) is left to the other shortcuts (`1` adds a
 * point); when the next key completes a shortcut, the drawing mode that the first digit
 * started is left. Any other key, or a pause longer than `NEXT_KEY_DELAY_MS`, ends the
 * sequence.
 */
export function behaviorPresetFavorites(context: iD.Context) {
    let _buffer = '';
    let _firstKeyPassedThrough = false;
    let _timeout: ReturnType<typeof setTimeout> | undefined;

    function behavior(selection: d3.Selection) {
        selection.on('keydown.preset-favorites', keydown, true);
    }

    function reset() {
        _buffer = '';
        _firstKeyPassedThrough = false;
        clearTimeout(_timeout);
        _timeout = undefined;
    }

    function keydown(d3_event: KeyboardEvent) {
        if (isTextInput(d3_event.target)) return;
        const key = d3_event.key.toLowerCase();
        // a letter only continues a sequence: it never starts one
        const canExtend = /^[0-9]$/.test(key) || (_buffer !== '' && /^[a-z]$/.test(key));
        if (d3_event.ctrlKey || d3_event.metaKey || d3_event.altKey || !canExtend) {
            reset();
            return;
        }
        handleKey(d3_event, key);
    }

    function handleKey(d3_event: KeyboardEvent, key: string) {
        const candidate = _buffer + key;
        const shortcuts = Object.keys(presetFavorites.getAllShortcuts());
        const isShortcut = shortcuts.includes(candidate);
        const startsLongerShortcut = shortcuts.some(shortcut =>
            shortcut.length > candidate.length && shortcut.startsWith(candidate)
        );

        if (!isShortcut && !startsLongerShortcut) {
            const restart = _buffer !== '' && /^[0-9]$/.test(key);
            reset();
            // the digit that broke a sequence may start a new one
            if (restart) handleKey(d3_event, key);
            return;
        }

        clearTimeout(_timeout);
        _buffer = candidate;

        if (candidate.length === 1 && !isShortcut) {
            _firstKeyPassedThrough = true;
        } else {
            d3_event.preventDefault();
            d3_event.stopImmediatePropagation();
            if (_firstKeyPassedThrough && /^add-/.test(context.mode().id)) {
                context.enter(modeBrowse(context));
            }
            _firstKeyPassedThrough = false;
        }

        if (isShortcut && !startsLongerShortcut) {
            run(candidate);
        } else {
            _timeout = setTimeout(() => isShortcut ? run(candidate) : reset(), NEXT_KEY_DELAY_MS);
        }
    }

    function run(shortcut: string) {
        reset();
        if (!context.editable()) return;

        const preset = presetManager.item(presetFavorites.getPreset(shortcut)!);
        if (!preset || !preset.addable()) return;

        const modeID = context.mode().id;
        if (modeID === 'select') {
            applyToSelection(preset, shortcut);
        } else if (modeID === 'browse' || /^add-/.test(modeID)) {
            draw(preset, shortcut);
        }
    }

    function draw(preset: NonNullable<Preset>, shortcut: string) {
        const geometry = preset.geometry.find(geometry => geometry in DRAWING_MODES) as keyof typeof DRAWING_MODES | undefined;
        if (!geometry) return;

        const { kind, mode } = DRAWING_MODES[geometry];
        context.enter(mode(context, {
            title: t.append(`modes.add_${kind}.title`),
            button: kind,
            description: t.append(`modes.add_${kind}.description`),
            preset: preset
        }));

        flash(t.append('preset_favorites.drawing', { preset: preset.name(), shortcut: shortcut }));
    }

    function applyToSelection(preset: NonNullable<Preset>, shortcut: string) {
        const graph = context.graph();
        const entityIDs = context.selectedIDs()
            .filter(entityID => presetFitsGeometry(preset, graph.geometry(entityID)));
        if (!entityIDs.length) return;

        context.perform(
            graph => entityIDs.reduce((graph, entityID) => {
                const oldPreset = presetManager.match(graph.entity(entityID), graph);
                return actionChangePreset(entityID, oldPreset, preset)(graph);
            }, graph),
            t('operations.change_tags.annotation')
        );

        flash(t.append('preset_favorites.applied', {
            preset: preset.name(),
            shortcut: shortcut,
            n: entityIDs.length
        }));
    }

    function flash(label: (selection: d3.Selection) => void) {
        (context.ui().flash as any)
            .duration(3000)
            .iconName('#iD-icon-apply')
            .iconClass('success')
            .label(label)();
    }

    return behavior;
}
