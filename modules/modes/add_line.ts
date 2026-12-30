import { actionAddEntity } from '../actions/add_entity';
import { actionAddMidpoint, type Edge } from '../actions/add_midpoint';
import { actionAddVertex } from '../actions/add_vertex';

import { behaviorAddWay } from '../behavior/add_way';
import { modeDrawLine } from './draw_line';
import { osmNode, osmWay } from '../osm';
import { utilIsDrawing } from '../util/util';
import { t } from '../core/localizer';
import { presetManager } from '../presets';
import type { coreContext, Mode } from '../core/context';
import type { Vec2 } from '../geo/vector';


export function modeAddLine(context: coreContext) {
    const mode: Mode = function() {};
    mode.title = t.append('modes.add_line.title');
    mode.button = 'line';
    mode.description = t.append('modes.add_line.description');
    mode.preset = presetManager.item('line');
    mode.key = '2';
    mode.id = 'add-line';

    var behavior = behaviorAddWay(context)
        .on('start', start)
        .on('startFromWay', startFromWay)
        .on('startFromNode', startFromNode);

    function defaultTags(loc: Vec2) {
        var defaultTags: Tags = {};
        if (mode.preset) defaultTags = mode.preset.setTags(defaultTags, 'line', false, loc);
        return defaultTags;
    }


    function start(loc: Vec2) {
        var startGraph = context.graph();
        var node = new osmNode({ loc: loc });
        var way = new osmWay({ tags: defaultTags(loc) });

        context.perform(
            actionAddEntity(node),
            actionAddEntity(way),
            actionAddVertex(way.id, node.id)
        );

        context.enter(modeDrawLine(context, way.id, startGraph, mode.button));
    }


    function startFromWay(loc: Vec2, edge: Edge) {
        var startGraph = context.graph();
        var node = new osmNode({ loc: loc });
        var way = new osmWay({ tags: defaultTags(loc) });

        context.perform(
            actionAddEntity(node),
            actionAddEntity(way),
            actionAddVertex(way.id, node.id),
            actionAddMidpoint({ loc: loc, edge: edge }, node)
        );

        context.enter(modeDrawLine(context, way.id, startGraph, mode.button));
    }


    function startFromNode(node: osmNode) {
        var startGraph = context.graph();
        var way = new osmWay({ tags: defaultTags(node.loc) });

        context.perform(
            actionAddEntity(way),
            actionAddVertex(way.id, node.id)
        );

        context.enter(modeDrawLine(context, way.id, startGraph, mode.button));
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
