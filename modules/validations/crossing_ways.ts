import { deepEqual } from 'fast-equals';

import { actionAddMidpoint, type Edge } from '../actions/add_midpoint';
import { actionChangeTags } from '../actions/change_tags';
import { actionMergeNodes } from '../actions/merge_nodes';
import { actionSplit } from '../actions/split';
import { modeSelect } from '../modes/select';
import { geoAngle, geoExtent, geoLatToMeters, geoLonToMeters, geoLineIntersection, geoPointInPolygon,
    geoSphericalClosestNode, geoSphericalDistance, geoVecAngle, geoVecLength, geoMetersToLat, geoMetersToLon } from '../geo';
import { osmNode } from '../osm/node';
import { osmFlowingWaterwayTagValues, osmPathHighwayTagValues, osmRailwayTrackTagValues, osmRoutableAerowayTags, osmRoutableHighwayTagValues } from '../osm/tags';
import { t } from '../core/localizer';
import { utilDisplayLabel } from '../util/utilDisplayLabel';
import { validationIssue, validationIssueFix } from '../core/validation';
import type { CreateValidator, Validator } from '../core/validation/models';
import type { EntityId, OsmEntity, osmWay, WayId } from '../osm';
import type { coreGraph, coreTree } from '../core';
import type { Vec2 } from '../geo/vector';
import type { Action } from '../core/history';

type FeatureType = `${'high' | 'water' | 'aero' | 'rail'}way` | 'building';

type FeatureTypePair = `${FeatureType | null}-${FeatureType | null}`;

interface Crossing {
    wayInfos: {
        way: osmWay;
        featureType: FeatureType;
        edge: Edge;
    }[];
    crossPoint: Vec2;
}

interface Data {
    edges: Edge[];
    featureTypes: FeatureType[];
    connectionTags: Tags | null;
}

export const validationCrossingWays: CreateValidator = (context) => {
    var type = 'crossing_ways';

    // returns the way or its parent relation, whichever has a useful feature type
    function getFeatureWithFeatureTypeTagsForWay(way: osmWay, graph: coreGraph) {
        if (getFeatureType(way, graph) === null) {
            // if the way doesn't match a feature type, check its parent relations
            var parentRels = graph.parentRelations(way);
            for (var i = 0; i < parentRels.length; i++) {
                var rel = parentRels[i];
                if (getFeatureType(rel, graph) !== null) {
                    return rel;
                }
            }
        }
        return way;
    }


    function hasTag(tags: Tags, key: TagKey) {
        return tags[key] !== undefined && tags[key] !== 'no';
    }

    function taggedAsIndoor(tags: Tags) {
        return hasTag(tags, 'indoor') ||
            hasTag(tags, 'level') ||
            tags.highway === 'corridor';
    }

    function allowsBridge(featureType: FeatureType) {
        return featureType === 'highway' || featureType === 'railway' || featureType === 'waterway' || featureType === 'aeroway';
    }
    function allowsTunnel(featureType: FeatureType) {
        return featureType === 'highway' || featureType === 'railway' || featureType === 'waterway';
    }

    // discard
    var ignoredBuildings: Record<string, true> = {
        demolished: true, dismantled: true, proposed: true, razed: true
    };


    function getFeatureType(entity: OsmEntity, graph: coreGraph): FeatureType | null {

        var geometry = entity.geometry(graph);
        if (geometry !== 'line' && geometry !== 'area') return null;

        var tags = entity.tags;

        if (tags.aeroway in osmRoutableAerowayTags) return 'aeroway';

        if (hasTag(tags, 'building') && !ignoredBuildings[tags.building]) return 'building';
        if (hasTag(tags, 'highway') && osmRoutableHighwayTagValues[tags.highway]) return 'highway';

        // don't check railway or waterway areas
        if (geometry !== 'line') return null;

        if (hasTag(tags, 'railway') && osmRailwayTrackTagValues[tags.railway]) return 'railway';
        if (hasTag(tags, 'waterway') && osmFlowingWaterwayTagValues[tags.waterway]) return 'waterway';

        return null;
    }


    function isLegitCrossing(tags1: Tags, featureType1: FeatureType, tags2: Tags, featureType2: FeatureType) {

        // assume 0 by default
        var level1 = tags1.level || '0';
        var level2 = tags2.level || '0';

        if (taggedAsIndoor(tags1) && taggedAsIndoor(tags2) && level1 !== level2) {
            // assume features don't interact if they're indoor on different levels
            return true;
        }

        // don't flag crossing waterways and pier/highways
        if (featureType1 === 'waterway' && featureType2 === 'highway' && tags2.man_made === 'pier') return true;
        if (featureType2 === 'waterway' && featureType1 === 'highway' && tags1.man_made === 'pier') return true;

        // don't flag crossing waterways and ice roads
        if (featureType1 === 'waterway' && featureType2 === 'highway' && tags2.ice_road === 'yes') return true;
        if (featureType2 === 'waterway' && featureType1 === 'highway' && tags1.ice_road === 'yes') return true;
        // ideally ice roads would get ice_road=yes, but lets avoid pushing suspect suggestion also with imperfect tagging
        if (featureType1 === 'waterway' && featureType2 === 'highway' && tags2.surface === 'ice') return true;
        if (featureType2 === 'waterway' && featureType1 === 'highway' && tags1.surface === 'ice') return true;

        if (tags1.layer !== undefined && tags1.layer === tags2.layer) return false; // Warn if both have the same defined layer

        const isElement1Bridge = allowsBridge(featureType1) && hasTag(tags1, 'bridge');
        const isElement2Bridge = allowsBridge(featureType2) && hasTag(tags2, 'bridge');
        if (isElement1Bridge !== isElement2Bridge) return true; // Either one is bridge, the other is not

        const isElement1Tunnel = allowsTunnel(featureType1) && hasTag(tags1, 'tunnel');
        const isElement2Tunnel = allowsTunnel(featureType2) && hasTag(tags2, 'tunnel');
        if (isElement1Tunnel !== isElement2Tunnel ) return true; // Either one is tunnel, the other is not

        return (tags1.layer || '0') !== (tags2.layer || '0');
    }


    // highway values for which we shouldn't recommend connecting to waterways
    var highwaysDisallowingFords: Record<TagValue, true> = {
        motorway: true, motorway_link: true, trunk: true, trunk_link: true,
        primary: true, primary_link: true, secondary: true, secondary_link: true
    };

    /**
     * @returns the tags for the connecting node, or null if the entities should not be joined
     */
    function tagsForConnectionNodeIfAllowed(entity1: OsmEntity, entity2: OsmEntity, graph: coreGraph, lessLikelyTags?: boolean): Tags | null {
        var featureType1 = getFeatureType(entity1, graph);
        var featureType2 = getFeatureType(entity2, graph);

        var geometry1 = entity1.geometry(graph);
        var geometry2 = entity2.geometry(graph);
        var bothLines = geometry1 === 'line' && geometry2 === 'line';

        const featureTypes = [featureType1, featureType2].sort().join('-') as FeatureTypePair;

        if (featureTypes === 'aeroway-aeroway') return {};

        if (featureTypes === 'aeroway-highway') {
            const isServiceRoad = entity1.tags.highway === 'service' || entity2.tags.highway === 'service';
            const isPath = entity1.tags.highway in osmPathHighwayTagValues || entity2.tags.highway in osmPathHighwayTagValues;
            // only significant roads get the aeroway=aircraft_crossing tag
            return isServiceRoad || isPath ? {} : { aeroway: 'aircraft_crossing' };
        }

        if (featureTypes === 'aeroway-railway') {
            return { aeroway: 'aircraft_crossing', railway: 'level_crossing' };
        }

        if (featureTypes === 'aeroway-waterway') return null;

        if (featureType1 === featureType2) {
            if (featureType1 === 'highway') {
                var entity1IsPath = osmPathHighwayTagValues[entity1.tags.highway];
                var entity2IsPath = osmPathHighwayTagValues[entity2.tags.highway];
                if ((entity1IsPath || entity2IsPath) && entity1IsPath !== entity2IsPath) {
                    // one feature is a path but not both

                    if (!bothLines) return {};

                    var roadFeature = entity1IsPath ? entity2 : entity1;
                    var pathFeature = entity1IsPath ? entity1 : entity2;
                    // don't mark path connections with tracks as crossings
                    if (roadFeature.tags.highway === 'track') {
                        return {};
                    }
                    // a sidewalk crossing a driveway is unremarkable and unlikely to be interrupted by the driveway
                    // a sidewalk crossing another kind of service road may be similarly unremarkable
                    if (!lessLikelyTags &&
                        roadFeature.tags.highway === 'service' &&
                        pathFeature.tags.highway === 'footway' && pathFeature.tags.footway === 'sidewalk') {
                        return {};
                    }
                    if (['marked', 'unmarked', 'traffic_signals', 'uncontrolled'].indexOf(pathFeature.tags.crossing) !== -1) {
                        // if the path is a crossing, match the crossing type and markings
                        var tags: Tags = { highway: 'crossing', crossing: pathFeature.tags.crossing };
                        if ('crossing:markings' in pathFeature.tags) {
                            tags['crossing:markings'] = pathFeature.tags['crossing:markings'];
                        }
                        return tags;
                    }
                    // don't add a `crossing` subtag to ambiguous crossings
                    return { highway: 'crossing' };
                }
                return {};
            }
            if (featureType1 === 'waterway') return {};
            if (featureType1 === 'railway') {
                return { railway: 'railway_crossing' };
            }

        } else {
            if (featureTypes.indexOf('highway') !== -1) {
                if (featureTypes.indexOf('railway') !== -1) {
                    if (!bothLines) return {};

                    var isTram = entity1.tags.railway === 'tram' || entity2.tags.railway === 'tram';

                    if (osmPathHighwayTagValues[entity1.tags.highway] ||
                        osmPathHighwayTagValues[entity2.tags.highway]) {

                        // path-tram connections use this tag
                        if (isTram) return { railway: 'tram_crossing' };

                        // other path-rail connections use this tag
                        return { railway: 'crossing' };
                    } else {
                        // path-tram connections use this tag
                        if (isTram) return { railway: 'tram_level_crossing' };

                        // other road-rail connections use this tag
                        return { railway: 'level_crossing' };
                    }
                }

                if (featureTypes.indexOf('waterway') !== -1) {
                    // do not allow fords on structures
                    if (hasTag(entity1.tags, 'tunnel') && hasTag(entity2.tags, 'tunnel')) return null;
                    if (hasTag(entity1.tags, 'bridge') && hasTag(entity2.tags, 'bridge')) return null;

                    if (highwaysDisallowingFords[entity1.tags.highway] ||
                        highwaysDisallowingFords[entity2.tags.highway]) {
                        // do not allow fords on major highways
                        return null;
                    }
                    return bothLines ? { ford: 'yes' } : {};
                }
            }
        }
        return null;
    }


    function isPointOnSegment(pt: Vec2, a: Vec2, b: Vec2): boolean {
        const eps = 1e-9;
        if (pt[0] < Math.min(a[0], b[0]) - eps || pt[0] > Math.max(a[0], b[0]) + eps ||
            pt[1] < Math.min(a[1], b[1]) - eps || pt[1] > Math.max(a[1], b[1]) + eps) {
            return false;
        }
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const lenSq = dx * dx + dy * dy;
        if (lenSq === 0) {
            return Math.hypot(pt[0] - a[0], pt[1] - a[1]) <= eps;
        }
        const cross = Math.abs((pt[0] - a[0]) * dy - (pt[1] - a[1]) * dx);
        return cross / Math.sqrt(lenSq) <= eps;
    }

    function isPointOnRing(pt: Vec2, ring: Vec2[]): boolean {
        for (let i = 0; i < ring.length - 1; i++) {
            if (isPointOnSegment(pt, ring[i], ring[i + 1])) return true;
        }
        return false;
    }

    function pointStrictlyInRing(pt: Vec2, ring: Vec2[]): boolean {
        if (ring.length < 4) return false;
        if (isPointOnRing(pt, ring)) return false;
        return geoPointInPolygon(pt, ring);
    }

    function pointInOrOnRing(pt: Vec2, ring: Vec2[]): boolean {
        if (ring.length < 4) return false;
        return isPointOnRing(pt, ring) || geoPointInPolygon(pt, ring);
    }

    function getBuildingPolygons(entity: OsmEntity, graph: coreGraph): Vec2[][][] {
        if (entity.type === 'way') {
            if (!entity.isClosed()) return [];
            const ring = graph.childNodes(entity).map(n => n.loc);
            return ring.length >= 4 ? [[ring]] : [];
        } else if (entity.type === 'relation' && entity.isMultipolygon()) {
            const gj = entity.asGeoJSON(graph);
            if (gj.type === 'MultiPolygon') {
                return gj.coordinates as Vec2[][][];
            }
        }
        return [];
    }

    function pointStrictlyInPolygons(pt: Vec2, polygons: Vec2[][][]): boolean {
        return polygons.some(poly => {
            if (!poly.length || !pointStrictlyInRing(pt, poly[0])) return false;
            for (let i = 1; i < poly.length; i++) {
                if (pointInOrOnRing(pt, poly[i])) return false;
            }
            return true;
        });
    }

    function findBuildingOverlapPoint(entityA: OsmEntity, entityB: OsmEntity, graph: coreGraph): Vec2 | null {
        // Canonical ordering ensures validating either building returns the exact same point & issue ID
        const [first, second] = entityA.id < entityB.id ? [entityA, entityB] : [entityB, entityA];
        const polysFirst = getBuildingPolygons(first, graph);
        const polysSecond = getBuildingPolygons(second, graph);
        if (!polysFirst.length || !polysSecond.length) return null;

        function checkRingsInside(candidatePolys: Vec2[][][], containerPolys: Vec2[][][]): Vec2 | null {
            for (const poly of candidatePolys) {
                for (const ring of poly) {
                    for (let i = 0; i < ring.length - 1; i++) {
                        if (pointStrictlyInPolygons(ring[i], containerPolys)) {
                            return ring[i];
                        }
                    }
                    for (let i = 0; i < ring.length - 1; i++) {
                        const mid: Vec2 = [
                            (ring[i][0] + ring[i + 1][0]) / 2,
                            (ring[i][1] + ring[i + 1][1]) / 2
                        ];
                        if (pointStrictlyInPolygons(mid, containerPolys)) {
                            return mid;
                        }
                    }
                }
            }
            return null;
        }

        return checkRingsInside(polysFirst, polysSecond) || checkRingsInside(polysSecond, polysFirst);
    }


    function findCrossingsByWay(way1: osmWay, graph: coreGraph, tree: coreTree): Crossing[] {
        var edgeCrossInfos: Crossing[] = [];
        if (way1.type !== 'way') return edgeCrossInfos;

        var taggedFeature1 = getFeatureWithFeatureTypeTagsForWay(way1, graph);
        var way1FeatureType = getFeatureType(taggedFeature1, graph);
        if (way1FeatureType === null) return edgeCrossInfos;

        var checkedSingleCrossingWays: Record<WayId, boolean> = {};

        // declare vars ahead of time to reduce garbage collection
        var i, j;
        var extent;
        var n1, n2, nA, nB, nAId, nBId;
        var segment1, segment2;
        var oneOnly;
        var segmentInfos, segment2Info, way2, taggedFeature2, way2FeatureType;
        var way1Nodes = graph.childNodes(way1);
        var comparedWays: Record<WayId, true> = {};
        for (i = 0; i < way1Nodes.length - 1; i++) {
            n1 = way1Nodes[i];
            n2 = way1Nodes[i + 1];
            extent = geoExtent([
                [
                    Math.min(n1.loc[0], n2.loc[0]),
                    Math.min(n1.loc[1], n2.loc[1])
                ],
                [
                    Math.max(n1.loc[0], n2.loc[0]),
                    Math.max(n1.loc[1], n2.loc[1])
                ]
            ]);

            // Optimize by only checking overlapping segments, not every segment
            // of overlapping ways
            segmentInfos = tree.waySegments(extent, graph);

            for (j = 0; j < segmentInfos.length; j++) {
                segment2Info = segmentInfos[j];

                // don't check for self-intersection in this validation
                if (segment2Info.wayId === way1.id) continue;

                // skip if this way was already checked and only one issue is needed
                if (checkedSingleCrossingWays[segment2Info.wayId]) continue;

                // mark this way as checked even if there are no crossings
                comparedWays[segment2Info.wayId] = true;

                way2 = graph.hasEntity(segment2Info.wayId);
                if (!way2) continue;
                taggedFeature2 = getFeatureWithFeatureTypeTagsForWay(way2, graph);
                // only check crossing highway, waterway, building, and railway
                way2FeatureType = getFeatureType(taggedFeature2, graph);

                if (way2FeatureType === null ||
                    isLegitCrossing(taggedFeature1.tags, way1FeatureType, taggedFeature2.tags, way2FeatureType)) {
                    continue;
                }

                // create only one issue for building crossings
                oneOnly = way1FeatureType === 'building' || way2FeatureType === 'building';

                nAId = segment2Info.nodes[0];
                nBId = segment2Info.nodes[1];
                if (nAId === n1.id || nAId === n2.id ||
                    nBId === n1.id || nBId === n2.id) {
                    // n1 or n2 is a connection node; skip
                    continue;
                }
                nA = graph.hasEntity(nAId);
                if (!nA) continue;
                nB = graph.hasEntity(nBId);
                if (!nB) continue;

                segment1 = [n1.loc, n2.loc];
                segment2 = [nA.loc, nB.loc];
                var point = geoLineIntersection(segment1, segment2);
                if (point) {
                    edgeCrossInfos.push({
                        wayInfos: [
                            {
                                way: way1,
                                featureType: way1FeatureType,
                                edge: [n1.id, n2.id]
                            },
                            {
                                way: way2,
                                featureType: way2FeatureType,
                                edge: [nA.id, nB.id]
                            }
                        ],
                        crossPoint: point
                    });
                    if (oneOnly) {
                        checkedSingleCrossingWays[way2.id] = true;
                        break;
                    }
                }
            }
        }

        // For closed building areas, also check for overlapping buildings that do not have
        // crossing edges (e.g. sharing nodes with interior vertices, or one inside another) - #10137
        if (way1FeatureType === 'building' && way1.isClosed() && way1Nodes.length >= 4) {
            const checkedTaggedFeatures: Record<EntityId, boolean> = {};
            for (const crossedWayId of Object.keys(checkedSingleCrossingWays) as WayId[]) {
                const crossedWay = graph.hasEntity(crossedWayId);
                if (crossedWay) {
                    checkedTaggedFeatures[getFeatureWithFeatureTypeTagsForWay(crossedWay, graph).id] = true;
                }
            }
            const nearbyEntities = tree.intersects(way1.extent(graph), graph);

            for (const candidate of nearbyEntities) {
                if (candidate.type !== 'way' || candidate.id === way1.id) continue;
                if (checkedSingleCrossingWays[candidate.id]) continue;

                const candidateTagged = getFeatureWithFeatureTypeTagsForWay(candidate, graph);
                if (candidateTagged.id === taggedFeature1.id) continue;
                if (checkedTaggedFeatures[candidateTagged.id]) continue;

                const candidateType = getFeatureType(candidateTagged, graph);
                if (candidateType !== 'building') continue;

                checkedTaggedFeatures[candidateTagged.id] = true;

                if (isLegitCrossing(taggedFeature1.tags, way1FeatureType, candidateTagged.tags, candidateType)) {
                    continue;
                }

                const overlapPoint = findBuildingOverlapPoint(taggedFeature1, candidateTagged, graph);
                if (overlapPoint) {
                    checkedSingleCrossingWays[candidate.id] = true;
                    edgeCrossInfos.push({
                        wayInfos: [
                            {
                                way: way1,
                                featureType: way1FeatureType,
                                edge: [way1.nodes[0], way1.nodes[1]]
                            },
                            {
                                way: candidate,
                                featureType: candidateType,
                                edge: [candidate.nodes[0], candidate.nodes[1]]
                            }
                        ],
                        crossPoint: overlapPoint
                    });
                }
            }
        }

        return edgeCrossInfos;
    }


    function waysToCheck(entity: OsmEntity, graph: coreGraph): osmWay[] {
        var featureType = getFeatureType(entity, graph);
        if (!featureType) return [];

        if (entity.type === 'way') {
            return [entity];
        } else if (entity.type === 'relation') {
            return entity.members.reduce<osmWay[]>(function(array, member) {
                if (member.type === 'way' &&
                    // only look at geometry ways
                    (!member.role || member.role === 'outer' || member.role === 'inner')) {
                    var entity = graph.hasEntity(member.id);
                    // don't add duplicates
                    if (entity?.type === 'way' && array.indexOf(entity) === -1) {
                        array.push(entity);
                    }
                }
                return array;
            }, []);
        }
        return [];
    }


    const validation: Validator = function checkCrossingWays(entity, graph) {

        var tree = context.history().tree();

        var ways = waysToCheck(entity, graph);

        var issues = [];
        // declare these here to reduce garbage collection
        var wayIndex, crossingIndex, crossings;
        for (wayIndex in ways) {
            crossings = findCrossingsByWay(ways[wayIndex], graph, tree);
            for (crossingIndex in crossings) {
                issues.push(createIssue(crossings[crossingIndex], graph));
            }
        }
        return issues;
    };


    function createIssue(crossing: Crossing, graph: coreGraph) {
        var entities = crossing.wayInfos.map(function(wayInfo) {
            return getFeatureWithFeatureTypeTagsForWay(wayInfo.way, graph);
        });
        var edges = [crossing.wayInfos[0].edge, crossing.wayInfos[1].edge];
        var featureTypes = [crossing.wayInfos[0].featureType, crossing.wayInfos[1].featureType];

        var connectionTags = tagsForConnectionNodeIfAllowed(entities[0], entities[1], graph);

        var featureType1 = crossing.wayInfos[0].featureType;
        var featureType2 = crossing.wayInfos[1].featureType;

        var isCrossingIndoors = taggedAsIndoor(entities[0].tags) && taggedAsIndoor(entities[1].tags);
        var isCrossingTunnels = allowsTunnel(featureType1) && hasTag(entities[0].tags, 'tunnel') &&
                                allowsTunnel(featureType2) && hasTag(entities[1].tags, 'tunnel');
        var isCrossingBridges = allowsBridge(featureType1) && hasTag(entities[0].tags, 'bridge') &&
                                allowsBridge(featureType2) && hasTag(entities[1].tags, 'bridge');

        var subtype = [featureType1, featureType2].sort().join('-');

        var crossingTypeID = subtype;

        if (isCrossingIndoors) {
            crossingTypeID = 'indoor-indoor';
        } else if (isCrossingTunnels) {
            crossingTypeID = 'tunnel-tunnel';
        } else if (isCrossingBridges) {
            crossingTypeID = 'bridge-bridge';
        }
        if (connectionTags && (isCrossingIndoors || isCrossingTunnels || isCrossingBridges)) {
            crossingTypeID += '_connectable';
        }

        // Differentiate based on the loc rounded to 4 digits, since two ways can cross multiple times.
        var uniqueID = crossing.crossPoint[0].toFixed(4) + ',' + crossing.crossPoint[1].toFixed(4);

        return new validationIssue<Data>({
            type: type,
            subtype: subtype,
            severity: 'warning',
            message: function(context) {
                var graph = context.graph();
                var entity1 = graph.hasEntity(this.entityIds[0]),
                    entity2 = graph.hasEntity(this.entityIds[1]);
                return (entity1 && entity2) ? t.append('issues.crossing_ways.message', {
                    feature: utilDisplayLabel(entity1, graph, featureType1 === 'building'),
                    feature2: utilDisplayLabel(entity2, graph, featureType2 === 'building')
                }) : '';
            },
            reference: showReference,
            entityIds: entities.map(function(entity) {
                return entity.id;
            }),
            data: {
                edges: edges,
                featureTypes: featureTypes,
                connectionTags: connectionTags
            },
            hash: uniqueID,
            loc: crossing.crossPoint,
            dynamicFixes: function(context) {
                var mode = context.mode();
                if (!mode || mode.id !== 'select' || mode.selectedIDs!().length !== 1) return [];

                var selectedIndex = this.entityIds[0] === mode.selectedIDs!()[0] ? 0 : 1;
                var selectedFeatureType = this.data!.featureTypes[selectedIndex];
                var otherFeatureType = this.data!.featureTypes[selectedIndex === 0 ? 1 : 0];

                var fixes: validationIssueFix<Data>[] = [];

                if (connectionTags) {
                    fixes.push(makeConnectWaysFix(this.data!.connectionTags!));
                    let lessLikelyConnectionTags = tagsForConnectionNodeIfAllowed(entities[0], entities[1], graph, true);
                    if (lessLikelyConnectionTags && !deepEqual(connectionTags, lessLikelyConnectionTags)) {
                        fixes.push(makeConnectWaysFix(lessLikelyConnectionTags));
                    }
                }

                if (isCrossingIndoors) {
                    fixes.push(new validationIssueFix({
                        icon: 'iD-icon-layers',
                        title: t.append('issues.fix.use_different_levels.title')
                    }));
                } else if (isCrossingTunnels ||
                    isCrossingBridges ||
                    featureType1 === 'building' ||
                    featureType2 === 'building')  {

                    fixes.push(makeChangeLayerFix('higher'));
                    fixes.push(makeChangeLayerFix('lower'));

                // can only add bridge/tunnel if both features are lines
                } else if (context.graph().geometry(this.entityIds[0]) === 'line' &&
                    context.graph().geometry(this.entityIds[1]) === 'line') {

                    // don't recommend adding bridges to waterways since they're uncommon
                    if (allowsBridge(selectedFeatureType) && selectedFeatureType !== 'waterway') {
                        fixes.push(makeAddBridgeOrTunnelFix('add_a_bridge', 'temaki-bridge', 'bridge'));
                    }

                    // don't recommend adding tunnels under waterways since they're uncommon
                    var skipTunnelFix = otherFeatureType === 'waterway' && selectedFeatureType !== 'waterway';
                    if (allowsTunnel(selectedFeatureType) && !skipTunnelFix) {
                        if (selectedFeatureType === 'waterway') {
                            // naming piped waterway "tunnel" is a confusing osmism, culvert should be more clear
                            fixes.push(makeAddBridgeOrTunnelFix('add_a_culvert', 'temaki-waste', 'tunnel'));
                        } else {
                            fixes.push(makeAddBridgeOrTunnelFix('add_a_tunnel', 'temaki-tunnel', 'tunnel'));
                        }
                    }
                }

                // repositioning the features is always an option
                fixes.push(new validationIssueFix({
                    icon: 'iD-operation-move',
                    title: t.append('issues.fix.reposition_features.title')
                }));

                if (featureType1 === 'building' || featureType2 === 'building') {
                    // if the validation is about overlapping buildings:
                    // show "reposition features" suggestion first, as that is most often
                    // most sensible fix for those errors, see #11329
                    fixes.unshift(fixes.pop()!);
                }

                return fixes;
            }
        });

        function showReference(selection: d3.Selection) {
            selection.selectAll('.issue-reference')
                .data([0])
                .enter()
                .append('div')
                .attr('class', 'issue-reference')
                .call(t.append('issues.crossing_ways.' + crossingTypeID + '.reference'));
        }
    }

    function makeAddBridgeOrTunnelFix(fixTitleID: string, iconName: string, bridgeOrTunnel: 'bridge' | 'tunnel') {
        return new validationIssueFix<Data>({
            icon: iconName,
            title: t.append('issues.fix.' + fixTitleID + '.title'),
            onClick: function(context) {
                var mode = context.mode();
                if (!mode || mode.id !== 'select') return;

                var selectedIDs = mode.selectedIDs!();
                if (selectedIDs.length !== 1) return;

                var selectedWayID = selectedIDs[0] as WayId;
                if (!context.hasEntity(selectedWayID)) return;

                var resultWayIDs = [selectedWayID];

                var edge: Edge, crossedEdge: Edge, crossedWayID: WayId;
                if (this.issue!.entityIds[0] === selectedWayID) {
                    edge = this.issue!.data!.edges[0];
                    crossedEdge = this.issue!.data!.edges[1];
                    crossedWayID = this.issue!.entityIds[1] as WayId;
                } else {
                    edge = this.issue!.data!.edges[1];
                    crossedEdge = this.issue!.data!.edges[0];
                    crossedWayID = this.issue!.entityIds[0] as WayId;
                }

                var crossingLoc = this.issue!.loc!;

                var projection = context.projection;

                var action: Action = function actionAddStructure(graph) {

                    var edgeNodes = [graph.entity(edge[0]), graph.entity(edge[1])];

                    var crossedWay = graph.hasEntity(crossedWayID);
                    // use the explicit width of the crossed feature as the structure length, if available
                    var structLengthMeters = crossedWay && isFinite(+crossedWay.tags.width) ? +crossedWay.tags.width : 0;
                    if (!structLengthMeters) {
                        // if no explicit width is set, approximate the width based on the tags
                        structLengthMeters = crossedWay?.impliedLineWidthMeters() || 0;
                    }
                    if (structLengthMeters) {
                        if (crossedWay && getFeatureType(crossedWay, graph) === 'railway') {
                            // bridges over railways are generally much longer than the rail bed itself, compensate
                            structLengthMeters *= 2;
                        }
                    } else {
                        // should ideally never land here since all rail/water/road tags should have an implied width
                        structLengthMeters = 8;
                    }

                    var a1 = geoAngle(edgeNodes[0], edgeNodes[1], projection) + Math.PI;
                    var a2 = geoAngle(graph.entity(crossedEdge[0]), graph.entity(crossedEdge[1]), projection) + Math.PI;
                    var crossingAngle = Math.max(a1, a2) - Math.min(a1, a2);
                    if (crossingAngle > Math.PI) crossingAngle -= Math.PI;
                    // lengthen the structure to account for the angle of the crossing
                    structLengthMeters = ((structLengthMeters / 2) / Math.sin(crossingAngle)) * 2;

                    // add padding since the structure must extend past the edges of the crossed feature
                    structLengthMeters += 4;

                    // clamp the length to a reasonable range
                    structLengthMeters = Math.min(Math.max(structLengthMeters, 4), 50);

                    function geomToProj(geoPoint: Vec2): Vec2 {
                        return [
                            geoLonToMeters(geoPoint[0], geoPoint[1]),
                            geoLatToMeters(geoPoint[1])
                        ];
                    }
                    function projToGeom(projPoint: Vec2): Vec2 {
                        var lat = geoMetersToLat(projPoint[1]);
                        return [
                            geoMetersToLon(projPoint[0], lat),
                            lat
                        ];
                    }

                    var projEdgeNode1 = geomToProj(edgeNodes[0].loc);
                    var projEdgeNode2 = geomToProj(edgeNodes[1].loc);

                    var projectedAngle = geoVecAngle(projEdgeNode1, projEdgeNode2);

                    var projectedCrossingLoc = geomToProj(crossingLoc);
                    var linearToSphericalMetersRatio = geoVecLength(projEdgeNode1, projEdgeNode2) /
                        geoSphericalDistance(edgeNodes[0].loc, edgeNodes[1].loc);

                    function locSphericalDistanceFromCrossingLoc(angle: number, distanceMeters: number) {
                        var lengthSphericalMeters = distanceMeters * linearToSphericalMetersRatio;
                        return projToGeom([
                            projectedCrossingLoc[0] + Math.cos(angle) * lengthSphericalMeters,
                            projectedCrossingLoc[1] + Math.sin(angle) * lengthSphericalMeters
                        ]);
                    }

                    var endpointLocGetter1 = function(lengthMeters: number) {
                        return locSphericalDistanceFromCrossingLoc(projectedAngle, lengthMeters);
                    };
                    var endpointLocGetter2 = function(lengthMeters: number) {
                        return locSphericalDistanceFromCrossingLoc(projectedAngle + Math.PI, lengthMeters);
                    };

                    // avoid creating very short edges from splitting too close to another node
                    var minEdgeLengthMeters = 0.55;

                    // decide where to bound the structure along the way, splitting as necessary
                    function determineEndpoint(edge: Edge, endNode: osmNode, locGetter: (idealLengthMeters: number) => Vec2) {
                        var newNode;

                        var idealLengthMeters = structLengthMeters / 2;

                        // distance between the crossing location and the end of the edge,
                        // the maximum length of this side of the structure
                        var crossingToEdgeEndDistance = geoSphericalDistance(crossingLoc, endNode.loc);

                        if (crossingToEdgeEndDistance - idealLengthMeters > minEdgeLengthMeters) {
                            // the edge is long enough to insert a new node

                            // the loc that would result in the full expected length
                            var idealNodeLoc = locGetter(idealLengthMeters);

                            newNode = new osmNode();
                            graph = actionAddMidpoint({ loc: idealNodeLoc, edge: edge }, newNode)(graph);

                        } else {
                            var edgeCount = 0;
                            endNode.parentIntersectionWays(graph).forEach(function(way) {
                                way.nodes.forEach(function(nodeID) {
                                    if (nodeID === endNode.id) {
                                        if ((endNode.id === way.first() && endNode.id !== way.last()) ||
                                            (endNode.id === way.last() && endNode.id !== way.first())) {
                                            edgeCount += 1;
                                        } else {
                                            edgeCount += 2;
                                        }
                                    }
                                });
                            });

                            if (edgeCount >= 3) {
                                // the end node is a junction, try to leave a segment
                                // between it and the structure - #7202

                                var insetLength = crossingToEdgeEndDistance - minEdgeLengthMeters;
                                if (insetLength > minEdgeLengthMeters) {
                                    var insetNodeLoc = locGetter(insetLength);
                                    newNode = new osmNode();
                                    graph = actionAddMidpoint({ loc: insetNodeLoc, edge: edge }, newNode)(graph);
                                }
                            }
                        }

                        // if the edge is too short to subdivide as desired, then
                        // just bound the structure at the existing end node
                        if (!newNode) newNode = endNode;

                        var splitAction = actionSplit([newNode.id])
                            .limitWays(resultWayIDs); // only split selected or created ways

                        // do the split
                        graph = splitAction(graph);
                        if (splitAction.getCreatedWayIDs!().length) {
                            resultWayIDs.push(splitAction.getCreatedWayIDs!()[0]);
                        }

                        return newNode;
                    }

                    var structEndNode1 = determineEndpoint(edge, edgeNodes[1], endpointLocGetter1);
                    var structEndNode2 = determineEndpoint([edgeNodes[0].id, structEndNode1.id], edgeNodes[0], endpointLocGetter2);

                    var structureWay = resultWayIDs.map(function(id) {
                        return graph.entity(id);
                    }).find(function(way) {
                        return way.nodes.indexOf(structEndNode1.id) !== -1 &&
                            way.nodes.indexOf(structEndNode2.id) !== -1;
                    })!;

                    var tags = { ...structureWay.tags }; // copy tags
                    if (bridgeOrTunnel === 'bridge'){
                        tags.bridge = 'yes';
                        tags.layer = '1';
                    } else {
                        var tunnelValue = 'yes';
                        if (getFeatureType(structureWay, graph) === 'waterway') {
                            // use `tunnel=culvert` for waterways by default
                            tunnelValue = 'culvert';
                        }
                        tags.tunnel = tunnelValue;
                        tags.layer = '-1';
                    }
                    // apply the structure tags to the way
                    graph = actionChangeTags(structureWay.id, tags)(graph);
                    return graph;
                };

                context.perform(action, t('issues.fix.' + fixTitleID + '.annotation'));
                context.enter(modeSelect(context, resultWayIDs));
            }
        });
    }

    function makeConnectWaysFix(connectionTags: Tags) {

        var fixTitleID = 'connect_features';
        var fixIcon = 'iD-icon-crossing';
        if (connectionTags.highway === 'crossing') {
            fixTitleID = 'connect_using_crossing';
            fixIcon = 'temaki-pedestrian';
        }
        if (connectionTags.ford) {
            fixTitleID = 'connect_using_ford';
            fixIcon = 'roentgen-ford';
        }

        const fix = new validationIssueFix<Data>({
            icon: fixIcon,
            title: t.append('issues.fix.' + fixTitleID + '.title'),
            onClick: function(context) {
                var loc = this.issue!.loc!;
                var edges = this.issue!.data!.edges;

                context.perform(
                    function actionConnectCrossingWays(graph: coreGraph) {
                        // create the new node for the points
                        var node = new osmNode({ loc: loc, tags: connectionTags });
                        graph = graph.replace(node);

                        var nodesToMerge = [node.id];
                        var mergeThresholdInMeters = 0.75;

                        edges.forEach(function(edge) {
                            var edgeNodes = [graph.entity(edge[0]), graph.entity(edge[1])];
                            var nearby = geoSphericalClosestNode(edgeNodes, loc)!;
                            // if there is already a suitable node nearby, use that
                            // use the node if node has no interesting tags or if it is a crossing node #8326
                            if ((!nearby.node.hasInterestingTags() || nearby.node.isCrossing()) && nearby.distance < mergeThresholdInMeters) {
                                nodesToMerge.push(nearby.node.id);
                            // else add the new node to the way
                            } else {
                                graph = actionAddMidpoint({loc: loc, edge: edge}, node)(graph);
                            }
                        });

                        if (nodesToMerge.length > 1) {
                            // if we're using nearby nodes, merge them with the new node
                            graph = actionMergeNodes(nodesToMerge, loc)(graph);
                        }

                        return graph;
                    },
                    t('issues.fix.connect_crossing_features.annotation')
                );
            }
        });
        fix._connectionTags = connectionTags;
        return fix;
    }

    function getSelectedFeature() {
        const mode = context.mode();
        if (!mode || mode.id !== 'select') return undefined;

        const selectedIDs = mode.selectedIDs!();
        if (selectedIDs.length !== 1) return undefined;

        const selectedID = selectedIDs[0];

        const entity = context.hasEntity(selectedID);
        return entity;
    }

    function makeChangeLayerFix(higherOrLower: 'higher' | 'lower') {
        const selectedFeature = getSelectedFeature()!;
        return new validationIssueFix<Data>({
            id: selectedFeature.id,
            icon: 'iD-icon-' + (higherOrLower === 'higher' ? 'up' : 'down'),
            title: selectedFeature
                ? t.append('issues.fix.tag_this_as_' + higherOrLower + '.informative_title', {
                    feature: utilDisplayLabel(selectedFeature, context.graph())
                })
                // in this context, there is no selected feature so we
                // have to show a generic name
                : t.append('issues.fix.tag_this_as_' + higherOrLower + '.title'),

            onClick: function(context) {
                const entity = getSelectedFeature();
                if (!entity) return;
                const selectedID = entity.id;


                if (!this.issue!.entityIds.some(function(entityId) {
                    return entityId === selectedID;
                })) return;

                var tags = { ...entity.tags };   // shallow copy
                var layer = tags.layer && Number(tags.layer);
                if (layer && !isNaN(layer)) {
                    if (higherOrLower === 'higher') {
                        layer += 1;
                    } else {
                        layer -= 1;
                    }
                } else {
                    if (higherOrLower === 'higher') {
                        layer = 1;
                    } else {
                        layer = -1;
                    }
                }
                tags.layer = layer.toString();
                context.perform(
                    actionChangeTags(entity.id, tags),
                    t('operations.change_tags.annotation')
                );
            }
        });
    }

    validation.type = type;

    return validation;
};
