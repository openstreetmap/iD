import { t } from '../core/localizer';
import { behaviorDraw } from '../behavior/draw';
import { modeBrowse } from './browse';
import { modeSelect } from './select';
import { osmNode } from '../osm/node';
import { actionAddEntity } from '../actions/add_entity';
import { actionChangeTags } from '../actions/change_tags';
import { actionAddMidpoint, type Edge } from '../actions/add_midpoint';
import { presetManager } from '../presets';
import type { coreContext } from '../core';
import type { Mode } from '../core/context';
import type { Vec2 } from '../geo/vector';
import { utilIsDrawing } from '../util/util';


export function modeAddPoint(context: coreContext) {
    const mode: Mode = function() {};
    mode.title = t.append('modes.add_point.title');
    mode.button = 'point';
    mode.description = t.append('modes.add_point.description');
    mode.preset = presetManager.item('point');
    mode.key = '1';
    mode.id = 'add-point';

    var behavior = behaviorDraw(context);
    behavior
        .on('click', add)
        .on('clickWay', addWay)
        .on('clickNode', addNode)
        .on('cancel', cancel)
        .on('finish', cancel);

    function defaultTags(loc: Vec2) {
        var defaultTags: Tags = {};
        if (mode.preset) defaultTags = mode.preset.setTags(defaultTags, 'point', false, loc);
        return defaultTags;
    }


    function add(loc: Vec2) {
        var node = new osmNode({ loc: loc, tags: defaultTags(loc) });

        context.perform(
            actionAddEntity(node),
            t('operations.add.annotation.point')
        );

        enterSelectMode(node);
    }


    function addWay(loc: Vec2, edge: Edge) {
        var node = new osmNode({ tags: defaultTags(loc) });

        context.perform(
            actionAddMidpoint({loc: loc, edge: edge}, node),
            t('operations.add.annotation.vertex')
        );

        enterSelectMode(node);
    }

    function enterSelectMode(node: osmNode) {
        context.enter(
            modeSelect(context, [node.id]).newFeature(true)
        );
    }


    function addNode(node: osmNode) {
        const _defaultTags = defaultTags(node.loc);
        if (Object.keys(_defaultTags).length === 0) {
            enterSelectMode(node);
            return;
        }

        var tags = { ...node.tags };  // shallow copy
        for (var key in _defaultTags) {
            tags[key] = _defaultTags[key];
        }

        context.perform(
            actionChangeTags(node.id, tags),
            t('operations.add.annotation.point')
        );

        enterSelectMode(node);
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
