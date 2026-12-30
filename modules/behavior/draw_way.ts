import { dispatch as d3_dispatch } from 'd3-dispatch';

import {
    select as d3_select
} from 'd3-selection';

import { presetManager } from '../presets';
import { t } from '../core/localizer';
import { actionAddMidpoint, type Edge } from '../actions/add_midpoint';
import { actionMoveNode } from '../actions/move_node';
import { actionNoop } from '../actions/noop';
import { behaviorDraw } from './draw';
import { geoChooseEdge, geoHasSelfIntersections } from '../geo';
import { modeBrowse } from '../modes/browse';
import { modeSelect } from '../modes/select';
import { osmNode } from '../osm/node';
import { utilBindDispatch, type On } from '../util/rebind';
import { utilKeybinding } from '../util';
import { getSet } from '../util/class';
import type { coreContext, coreGraph } from '../core';
import type { NodeId, OsmEntity, osmWay, WayId } from '../osm';
import type { Behaviour, Mode } from '../core/context';
import type { Geometry } from '@openstreetmap/id-tagging-schema';
import type { Vec2 } from '../geo/vector';
import type { Feature, Point } from 'geojson';

interface DatumProperties {
    target: boolean;
    entity: OsmEntity;
    nodes?: osmNode[];
    nope?: boolean;
}
export type DrawDatum = Partial<Feature<Point, DatumProperties>>;

type EventMap = {
    rejectedSelfIntersection: [];
}

export interface behaviorDrawWay extends Behaviour {
    activeID(): NodeId | undefined;
    nodeIndex: GetSet<this, number | undefined>;
    on: On<this, EventMap>;
    finish(): void;
    cancel(resetToStartGraph?: boolean): void;
    add(loc: Vec2, d: DrawDatum): void;
    addWay(loc: Vec2, edge: Edge, d: DrawDatum): void;
    addNode(node: osmNode, d: DrawDatum): void;
}

export function behaviorDrawWay(context: coreContext, wayID: WayId, mode: Mode, startGraph: coreGraph) {
    const keybinding = utilKeybinding('drawWay');

    var dispatch = d3_dispatch<object, EventMap>('rejectedSelfIntersection');

    var behavior = behaviorDraw(context);

    // Must be set by `drawWay.nodeIndex` before each install of this behavior.
    var _nodeIndex: number | undefined;

    var _origWay: osmWay;
    var _wayGeometry: Geometry;
    var _headNodeID: NodeId;
    var _annotation: string;

    var _pointerHasMoved = false;

    // The osmNode to be placed.
    // This is temporary and just follows the mouse cursor until an "add" event occurs.
    var _drawNode: osmNode | undefined;

    var _didResolveTempEdit = false;

    function createDrawNode(loc: Vec2) {
        // don't make the draw node until we actually need it
        _drawNode = new osmNode({ loc: loc });

        context.pauseChangeDispatch();
        context.replace(function actionAddDrawNode(graph) {
            // add the draw node to the graph and insert it into the way
            var way = graph.entity(wayID);
            return graph
                .replace(_drawNode!)
                .replace(way.addNode(_drawNode!.id, _nodeIndex));
        }, _annotation);
        context.resumeChangeDispatch();

        setActiveElements();
        return _drawNode;
    }

    function removeDrawNode() {

        context.pauseChangeDispatch();
        context.replace(
            function actionDeleteDrawNode(graph) {
               var way = graph.entity(wayID);
               return graph
                   .replace(way.removeNode(_drawNode!.id))
                   .remove(_drawNode!);
           },
            _annotation
        );
        _drawNode = undefined;
        context.resumeChangeDispatch();
    }


    function keydown(d3_event: KeyboardEvent) {
        if (d3_event.keyCode === utilKeybinding.modifierCodes.alt) {
            if (context.surface().classed('nope')) {
                context.surface()
                    .classed('nope-suppressed', true);
            }
            context.surface()
                .classed('nope', false)
                .classed('nope-disabled', true);
        }
    }


    function keyup(d3_event: KeyboardEvent) {
        if (d3_event.keyCode === utilKeybinding.modifierCodes.alt) {
            if (context.surface().classed('nope-suppressed')) {
                context.surface()
                    .classed('nope', true);
            }
            context.surface()
                .classed('nope-suppressed', false)
                .classed('nope-disabled', false);
        }
    }


    function allowsVertex(d: OsmEntity): d is osmNode {
        return d.geometry(context.graph()) === 'vertex' || presetManager.allowsVertex(d, context.graph());
    }


    // related code
    // - `mode/drag_node.js`     `doMove()`
    // - `behavior/draw.js`      `click()`
    // - `behavior/draw_way.js`  `move()`
    function move(d3_event: KeyboardEvent | PointerEvent, datum: DrawDatum) {

        var loc = context.map().mouseCoordinates();

        _drawNode ||= createDrawNode(loc);

        context.surface().classed('nope-disabled', d3_event.altKey);

        var targetLoc = datum && datum.properties && datum.properties.entity &&
            allowsVertex(datum.properties.entity) && datum.properties.entity.loc;
        var targetNodes = datum && datum.properties && datum.properties.nodes;

        if (targetLoc) {   // snap to node/vertex - a point target with `.loc`
            loc = targetLoc;

        } else if (targetNodes) {   // snap to way - a line target with `.nodes`
            var choice = geoChooseEdge(targetNodes, context.map().mouse(), context.projection, _drawNode.id);
            if (choice) {
                loc = choice.loc;
            }
        }

        context.replace(actionMoveNode(_drawNode.id, loc), _annotation);
        _drawNode = context.entity(_drawNode.id);
        checkGeometry(true /* includeDrawNode */);
    }


    // Check whether this edit causes the geometry to break.
    // If so, class the surface with a nope cursor.
    // `includeDrawNode` - Only check the relevant line segments if finishing drawing
    function checkGeometry(includeDrawNode?: boolean) {
        var nopeDisabled = context.surface().classed('nope-disabled');
        var isInvalid = isInvalidGeometry(includeDrawNode);

        if (nopeDisabled) {
            context.surface()
                .classed('nope', false)
                .classed('nope-suppressed', isInvalid);
        } else {
            context.surface()
                .classed('nope', isInvalid)
                .classed('nope-suppressed', false);
        }
    }


    function isInvalidGeometry(includeDrawNode?: boolean) {

        var testNode = _drawNode;

        // we only need to test the single way we're drawing
        var parentWay = context.graph().entity(wayID);
        var nodes = context.graph().childNodes(parentWay).slice();  // shallow copy

        if (includeDrawNode) {
            if (parentWay.isClosed()) {
                // don't test the last segment for closed ways - #4655
                // (still test the first segment)
                nodes.pop();
            }
        } else { // discount the draw node

            if (parentWay.isClosed()) {
                if (nodes.length < 3) return false;
                if (_drawNode) nodes.splice(-2, 1);
                testNode = nodes[nodes.length - 2];
            } else {
                // there's nothing we need to test if we ignore the draw node on open ways
                return false;
            }
        }

        return !!testNode && geoHasSelfIntersections(nodes, testNode.id);
    }


    function undone() {

        // undoing removed the temp edit
        _didResolveTempEdit = true;

        context.pauseChangeDispatch();

        var nextMode;

        if (context.graph() === startGraph) {
            // We've undone back to the initial state before we started drawing.
            // Just exit the draw mode without undoing whatever we did before
            // we entered the draw mode.
            nextMode = modeSelect(context, [wayID]);
        } else {
            // The `undo` only removed the temporary edit, so here we have to
            // manually undo to actually remove the last node we added. We can't
            // use the `undo` function since the initial "add" graph doesn't have
            // an annotation and so cannot be undone to.
            context.pop(1);

            // continue drawing
            nextMode = mode;
        }

        // clear the redo stack by adding and removing a blank edit
        context.perform(actionNoop());
        context.pop(1);

        context.resumeChangeDispatch();
        context.enter(nextMode);
    }


    function setActiveElements() {
        if (!_drawNode) return;

        context.surface().selectAll('.' + _drawNode.id)
            .classed('active', true);
    }


    const drawWay: behaviorDrawWay = function(surface) {
        _drawNode = undefined;
        _didResolveTempEdit = false;
        _origWay = context.entity(wayID);

        if (typeof _nodeIndex === 'number') {
            _headNodeID = _origWay.nodes[_nodeIndex];
        } else if (_origWay.isClosed()) {
            _headNodeID = _origWay.nodes[_origWay.nodes.length - 2];
        } else {
            _headNodeID = _origWay.nodes[_origWay.nodes.length - 1];
        }

        _wayGeometry = _origWay.geometry(context.graph());
        _annotation = t((_origWay.nodes.length === (_origWay.isClosed() ? 2 : 1) ?
            'operations.start.annotation.' :
            'operations.continue.annotation.') + _wayGeometry
        );
        _pointerHasMoved = false;

        // Push an annotated state for undo to return back to.
        // We must make sure to replace or remove it later.
        context.pauseChangeDispatch();
        context.perform(actionNoop(), _annotation);
        context.resumeChangeDispatch();

        behavior.hover()
            .initialNodeID(_headNodeID);

        behavior
            .on('move', (event, d) => {
                _pointerHasMoved = true;
                move(event, d);
            })
            .on('down', (event, d) => {
                move(event, d);
            })
            .on('downcancel', function() {
                if (_drawNode) removeDrawNode();
            })
            .on('click', drawWay.add)
            .on('clickWay', drawWay.addWay)
            .on('clickNode', drawWay.addNode)
            .on('undo', context.undo)
            .on('cancel', drawWay.cancel)
            .on('finish', drawWay.finish);

        d3_select(window)
            .on('keydown.drawWay', keydown)
            .on('keyup.drawWay', keyup);

        context.map()
            .dblclickZoomEnable(false)
            .on('drawn.draw', setActiveElements);

        setActiveElements();

        surface.call(behavior);

        context.history()
            .on('undone.draw', undone);
    };


    drawWay.off = function(surface) {

        if (!_didResolveTempEdit) {
            // Drawing was interrupted unexpectedly.
            // This can happen if the user changes modes,
            // clicks geolocate button, a hashchange event occurs, etc.

            // remove the temporary draw node
            context.pop(1);
        }

        _drawNode = undefined;
        _nodeIndex = undefined;

        context.map()
            .on('drawn.draw', null);

        surface.call(behavior.off)
            .selectAll('.active')
            .classed('active', false);

        surface
            .classed('nope', false)
            .classed('nope-suppressed', false)
            .classed('nope-disabled', false);

        d3_select(window)
            .on('keydown.drawWay', null)
            .on('keyup.drawWay', null);

        context.history()
            .on('undone.draw', null);
    };


    function attemptAdd(this: any, d: DrawDatum, loc: Vec2, doAdd: () => void) {

        if (_drawNode) {
            // move the node to the final loc in case move wasn't called
            // consistently (e.g. on touch devices)
            context.replace(actionMoveNode(_drawNode.id, loc), _annotation);
            _drawNode = context.entity(_drawNode.id);
        } else {
            createDrawNode(loc);
        }

        checkGeometry(true /* includeDrawNode */);
        if ((d && d.properties && d.properties.nope) || context.surface().classed('nope')) {
            if (!_pointerHasMoved) {
                // prevent the temporary draw node from appearing on touch devices
                removeDrawNode();
            }
            dispatch.call('rejectedSelfIntersection', this);
            return;   // can't click here
        }

        context.pauseChangeDispatch();
        doAdd();
        // we just replaced the temporary edit with the real one
        _didResolveTempEdit = true;
        context.resumeChangeDispatch();

        context.enter(mode);
    }


    // Accept the current position of the drawing node
    drawWay.add = function(loc, d) {
        attemptAdd(d, loc, function() {
            // don't need to do anything extra
        });
    };


    // Connect the way to an existing way
    drawWay.addWay = function(loc, edge, d) {
        attemptAdd(d, loc, function() {
            context.replace(
                actionAddMidpoint({ loc: loc, edge: edge }, _drawNode!),
                _annotation
            );
        });
    };


    // Connect the way to an existing node
    drawWay.addNode = function(node, d) {

        // finish drawing if the mapper targets the prior node
        if (node.id === _headNodeID ||
            // or the first node when drawing an area
            (_origWay.isClosed() && node.id === _origWay.first())) {
            drawWay.finish();
            return;
        }

        attemptAdd(d, node.loc, function() {
            context.replace(
                function actionReplaceDrawNode(graph) {
                    // remove the temporary draw node and insert the existing node
                    // at the same index

                    graph = graph
                        .replace(graph.entity(wayID).removeNode(_drawNode!.id))
                        .remove(_drawNode!);
                    return graph
                        .replace(graph.entity(wayID).addNode(node.id, _nodeIndex));
                },
                _annotation
            );
        });
    };

    function getFeatureType(ways: osmWay[]) {
        if (ways.every(way => way.isClosed())) return 'area';
        if (ways.every(way => !way.isClosed())) return 'line';
        return 'generic';
    }

    /** see PR #8671 and #9340 */
    function followMode(d3_event: KeyboardEvent) {
        if (_didResolveTempEdit) return;

        d3_event.preventDefault();

        try {
            // If we're drawing an area, the first node = last node.
            // (example: _origWay.nodes = [1,2,3,4,1])
            const isDrawingArea = _origWay.nodes.length > 1 && _origWay.nodes[0] === _origWay.nodes[_origWay.nodes.length - 1];

            let secondLastNodeId, lastNodeId;
            // (example: isDrawingArea = true; _origWay.nodes = [1,2,3,4,1]; secondLastNodeId = 3; lastNodeId = 4)
            // (example: isDrawingArea = false; _origWay.nodes = [1,2,3,4,5]; secondLastNodeId = 4; lastNodeId = 5)
            if (isDrawingArea) {
                [secondLastNodeId, lastNodeId] = _origWay.nodes.slice(-3);
            } else if (_nodeIndex === 0) {
                // appending an unclosed way at the start
                [lastNodeId, secondLastNodeId] = _origWay.nodes.slice(0);
            } else {
                [secondLastNodeId, lastNodeId] = _origWay.nodes.slice(-2);
            }

            // Unlike startGraph, the full history graph may contain unsaved vertices to follow.
            // https://github.com/openstreetmap/iD/issues/8749
            const historyGraph = context.history().graph();
            // Get all ways that include the last created node and are not the way you are currently drawing
            const lastNodesParents = historyGraph.parentWays(historyGraph.entity(lastNodeId)).filter(w => w.id !== wayID);

            // Find all the adjacent nodes in the graph
            const unfilteredNextNodeIds = lastNodesParents.flatMap(({nodes}) => {
                const indexOfLast = nodes.indexOf(lastNodeId);
                // If last created node is not first or last in way
                // (example: nodes = [1,2,3,4,1]; lastNodeId = 2; return [1,3])
                if (indexOfLast % (nodes.length - 1)) {
                    return [nodes[indexOfLast-1], nodes[indexOfLast+1]];
                }
                // If way is an area (example: nodes = [1,2,3,4,1]; lastNodeId = 1; return [2,4])
                if (nodes[0] === nodes[nodes.length - 1]) {
                    return [nodes[1], nodes[nodes.length - 2]];
                }
                // Way is not an area (example: nodes = [1,2,3,4,5]; lastNodeId = 5; return [4])
                // Way is not an area (example: nodes = [1,2,3,4,5]; lastNodeId = 1; return [2])
                return [indexOfLast ? nodes[nodes.length - 2] : nodes[1]];
            });
            // Removed the last created node from all possible candidates
            let nextNodeIds = unfilteredNextNodeIds.filter((id) => id !== secondLastNodeId);

            // There are no nodes that are adjacent to the last create node
            if (!nextNodeIds.length) return;

            // Check if there are multiple candidates or are all the same
            // (example: new Set([1,1,1]).size === 1) we will connect to `1`
            // (example: new Set([1,1,2]).size === 2) we will du further checks
            if (new Set([...nextNodeIds]).size > 1) {
                // This covers Case 1
                // video and illustration can be found at https://github.com/openstreetmap/iD/pull/9340
                //
                // Given Way segments that connect the current node to more than two nodes.
                // When Exactly one of the next nodes is only connected using one way segment.
                // Then Connect the current node to the node that is only connected using one way segment.
                //
                // (example: nextNodeIds = [1,1,2] will be converted to [2])
                // (example: nextNodeIds = [1,2] will be converted to [1, 2])
                nextNodeIds = nextNodeIds.filter((id,_,nodes) => nodes.lastIndexOf(id) === nodes.indexOf(id));
                if (nextNodeIds.length !== 1) {
                    const featureType = getFeatureType(lastNodesParents);
                    context.ui().flash
                        .duration(4000)
                        .iconName('#iD-icon-no')
                        .label(t.append(
                            // Needs more nodes when the previous node is not adjacent
                            // https://github.com/openstreetmap/iD/pull/9340#discussion_r1050118322
                            nextNodeIds.length === unfilteredNextNodeIds.length
                                ? 'operations.follow.error.needs_more_initial_nodes'
                                : `operations.follow.error.intersection_of_multiple_ways.${featureType}`
                        ))();
                    return;
                }
            }

            // Now we have only one candidate and will connect the path
            const nextNode = historyGraph.entity(nextNodeIds[0]);

            drawWay.addNode(nextNode, {
                geometry: { type: 'Point', coordinates: nextNode.loc },
                id: nextNode.id,
                properties: { target: true, entity: nextNode },
            });
        } catch {
            context.ui().flash
                .duration(4000)
                .iconName('#iD-icon-no')
                .label(t.append('operations.follow.error.unknown'))();
        }
    }

    keybinding.on(t('operations.follow.key'), followMode);
    d3_select(document).call(keybinding);

    // Finish the draw operation, removing the temporary edit.
    // If the way has enough nodes to be valid, it's selected.
    // Otherwise, delete everything and return to browse mode.
    drawWay.finish = function() {
        checkGeometry(false /* includeDrawNode */);
        if (context.surface().classed('nope')) {
            dispatch.call('rejectedSelfIntersection', this);
            return;   // can't click here
        }

        context.pauseChangeDispatch();
        // remove the temporary draw node
        context.pop(1);
        _didResolveTempEdit = true;
        context.resumeChangeDispatch();

        var way = context.hasEntity(wayID);
        if (!way || way.isDegenerate()) {
            drawWay.cancel(true);
            return;
        }

        window.setTimeout(function() {
            context.map().dblclickZoomEnable(true);
        }, 1000);

        var isNewFeature = !mode.isContinuing;
        context.enter(modeSelect(context, [wayID]).newFeature(isNewFeature));
    };


    // Cancel the draw operation, delete everything, and return to browse mode.
    drawWay.cancel = function(resetToStartGraph?: boolean) {
        context.pauseChangeDispatch();
        if (resetToStartGraph) {
            while (context.graph() !== startGraph) {
                context.pop();
            }
        } else {
            // remove the temporary draw node
            context.pop(1);
            _didResolveTempEdit = true;
            context.perform(() => startGraph, t(`operations.delete.annotation.${_wayGeometry}`));
        }
        context.enter(modeBrowse(context));
        context.resumeChangeDispatch();

        window.setTimeout(function() {
            context.map().dblclickZoomEnable(true);
        }, 1000);

        context.surface()
            .classed('nope', false)
            .classed('nope-disabled', false)
            .classed('nope-suppressed', false);
    };


    drawWay.nodeIndex = getSet(drawWay, () => _nodeIndex, _ => _nodeIndex = _);

    drawWay.activeID = getSet(drawWay, () => _drawNode && _drawNode.id, () => {
        // no assign
    });


    drawWay.on = utilBindDispatch(drawWay, dispatch);
    return drawWay;
}
