import type { coreGraph } from '../core';
import type { Action } from '../core/history';
import type { EntityId, OsmEntity, osmWay } from '../osm';
import { osmMatchTags, osmOneWayBackwardTags, osmOneWayForwardTags } from '../osm/tags';
import { presetManager } from '../presets';

export interface ActionReverse extends Action {
    entityID(): EntityId;
}

export interface ReverseOptions {
    reverseOneway?: boolean;
}

/**
Order the nodes of a way in reverse order and reverse any direction dependent tags
other than `oneway`. (We assume that correcting a backwards oneway is the primary
reason for reversing a way.)

In addition, numeric-valued `incline` tags are negated.

The JOSM implementation was used as a guide, but transformations that were of unclear benefit
or adjusted tags that don't seem to be used in practice were omitted.

References:
    http://wiki.openstreetmap.org/wiki/Forward_%26_backward,_left_%26_right
    http://wiki.openstreetmap.org/wiki/Key:direction#Steps
    http://wiki.openstreetmap.org/wiki/Key:incline
    http://wiki.openstreetmap.org/wiki/Route#Members
    http://josm.openstreetmap.de/browser/josm/trunk/src/org/openstreetmap/josm/corrector/ReverseWayTagCorrector.java
    http://wiki.openstreetmap.org/wiki/Tag:highway%3Dstop
    http://wiki.openstreetmap.org/wiki/Key:traffic_sign#On_a_way_or_area
*/
export function actionReverse(entityID: EntityId, options?: ReverseOptions): ActionReverse {
    var numeric = /^([+\-]?)(?=[\d.])/;
    var directionKey = /direction$/;
    var keyReplacements: [RegExp, string][] = [
        [/:right$/, ':left'],
        [/:left$/, ':right'],
        [/:forward$/, ':backward'],
        [/:backward$/, ':forward'],
        [/:right:/, ':left:'],
        [/:left:/, ':right:'],
        [/:forward:/, ':backward:'],
        [/:backward:/, ':forward:']
    ];
    var valueReplacements: Record<TagValue, TagValue> = {
        left: 'right',
        right: 'left',
        up: 'down',
        down: 'up',
        forward: 'backward',
        backward: 'forward',
        forwards: 'backward',
        backwards: 'forward',
    };
    // For some tags, keys or values like left/right/… don't refer to
    // way direction and thus should not be reversed.
    const keysToKeepUnchanged = [
        // https://github.com/openstreetmap/iD/issues/10736
        /^red_turn:(right|left):?/
    ];
    // If a key matches the key regex and any of the provided context
    // tag sets, it will not be reversed.
    const keyValuesToKeepUnchanged = [{
            keyRegex: /(^|_|:)(description|name|note|website|ref|source|comment|watch|attribution)(_|:|$)/,
            prerequisiteTags: [{}]
        }, {
            // Turn lanes are left/right to key (not way) direction - #5674
            keyRegex: /^turn:lanes:?/,
            prerequisiteTags: [{}]
        }, {
            // https://github.com/openstreetmap/iD/issues/10128
            keyRegex: /^side$/,
            prerequisiteTags: [{highway: 'cyclist_waiting_aid'}]
        }, {
            keyRegex: /^railway:turnout_side$/,
            prerequisiteTags: [{}]
        }
    ];
    var roleReplacements: Record<string, string> = {
        forward: 'backward',
        backward: 'forward',
        forwards: 'backward',
        backwards: 'forward'
    };

    var compassReplacements: Record<TagValue, TagValue> = {
        N: 'S',
        NNE: 'SSW',
        NE: 'SW',
        ENE: 'WSW',
        E: 'W',
        ESE: 'WNW',
        SE: 'NW',
        SSE: 'NNW',
        S: 'N',
        SSW: 'NNE',
        SW: 'NE',
        WSW: 'ENE',
        W: 'E',
        WNW: 'ESE',
        NW: 'SE',
        NNW: 'SSE'
    };


    function reverseKey(key: TagKey) {
        if (keysToKeepUnchanged.some(keyRegex => keyRegex.test(key))) {
            return key;
        }
        for (var i = 0; i < keyReplacements.length; ++i) {
            var replacement = keyReplacements[i];
            if (replacement[0].test(key)) {
                return key.replace(replacement[0], replacement[1]);
            }
        }
        return key;
    }


    function reverseConditionalOneway(value: TagValue): TagValue {
        const parts: string[] = [];
        let depth = 0;
        let start = 0;
        for (let i = 0; i < value.length; i++) {
            const ch = value[i];
            if (ch === '(') depth++;
            else if (ch === ')' && depth > 0) depth--;
            else if (ch === ';' && depth === 0) {
                parts.push(value.slice(start, i));
                start = i + 1;
            }
        }
        parts.push(value.slice(start));

        return parts.map(part => {
            const atIndex = part.indexOf('@');
            if (atIndex === -1) return part;
            const valPart = part.slice(0, atIndex);
            const condPart = part.slice(atIndex);
            const reversedVal = valPart.replace(/^\s*(yes|-1)\s*$/, (match, token) =>
                match.replace(token, token === 'yes' ? '-1' : 'yes')
            );
            return reversedVal + condPart;
        }).join(';');
    }


    function reverseValue(key: TagKey, value: TagValue, includeAbsolute: boolean, allTags: Tags) {
        for (let { keyRegex, prerequisiteTags } of keyValuesToKeepUnchanged) {
            if (keyRegex.test(key) && osmMatchTags(prerequisiteTags, allTags)) {
                return value;
            }
        }

        const isConditionalOneway = key === 'oneway:conditional' || (key.startsWith('oneway:') && key.endsWith(':conditional'));
        if (isConditionalOneway) {
            const isSingleDirectionOneway = allTags.oneway === 'yes' || allTags.oneway === '-1';
            if (options?.reverseOneway || !isSingleDirectionOneway) {
                return reverseConditionalOneway(value);
            }
            return value;
        }

        const forwardValues = osmOneWayForwardTags[key];
        const backwardValues = osmOneWayBackwardTags[key];

        if (key === 'incline' && numeric.test(value)) {
            return value.replace(numeric, function(_, sign) { return sign === '-' ? '' : '-'; });

        } else if (forwardValues && backwardValues && (forwardValues[value] || backwardValues[value])) {
            if (!options?.reverseOneway) return value;
            // this assumes that there will will never be duplicate oneway tags with the same meaning
            // e.g. oneway=yes and oneway=1
            return Object.keys(forwardValues[value] ? backwardValues : forwardValues)[0];

        } else if (includeAbsolute && directionKey.test(key)) {
            return value.split(';').map(value => {
                if (compassReplacements[value]) return compassReplacements[value];

                var degrees = Number(value);
                if (isFinite(degrees)) {
                    if (degrees < 180) {
                        degrees += 180;
                    } else {
                        degrees -= 180;
                    }
                    return degrees.toString();
                } else {
                    return valueReplacements[value] || value;
                }
            }).join(';');
        }
        return valueReplacements[value] || value;
    }

    /** @returns false or the name of the direction key */
    function supportsDirectionField(node: OsmEntity, graph: coreGraph): false | TagKey {
        const preset = presetManager.match(node, graph);
        const loc = node.extent(graph).center();
        const geometry = node.geometry(graph);

        const fields = [...preset.fields(loc), ...preset.moreFields(loc)];

        const maybeDirectionField = fields.find(field => {
            const isDirectionField = field.key && (field.key === 'direction' || field.key.endsWith(':direction'));
            // some direction fields are for angles, so ensure that the
            // direction field on this preset is not a numeric field.
            const isRelativeDirection = field.type !== 'number';

            // the field's geometry might be restricted to a subset of the preset's geometry
            const isGeometryValid = !field.geometry || field.geometry.includes(geometry);

            return isDirectionField && isRelativeDirection && isGeometryValid;
        });

        return maybeDirectionField?.key || false;
    }


    // Reverse the direction of tags attached to the nodes - #3076
    function reverseNodeTags(graph: coreGraph, nodeIDs: EntityId[]) {
        for (var i = 0; i < nodeIDs.length; i++) {
            var node = graph.hasEntity(nodeIDs[i]);
            if (!node || !Object.keys(node.tags).length) continue;

            let anyChanges = false;
            var tags: Tags = {};
            for (var key in node.tags) {
                const value = node.tags[key];

                const newKey = reverseKey(key);
                const newValue = reverseValue(key, value, node.id === entityID, node.tags);
                tags[newKey] = newValue;
                if (key !== newKey || value !== newValue) {
                    anyChanges = true;
                }
            }

            // for features whose presets have a direction field,
            // the first flip just adds the direction tag.
            const directionKey = supportsDirectionField(node, graph);
            if (node.id === entityID && !anyChanges && directionKey) {
                tags[directionKey] = 'forward';
            }

            graph = graph.replace(node.update({tags: tags}));
        }
        return graph;
    }


    function reverseWay(graph: coreGraph, way: osmWay) {
        var nodes = way.nodes.slice().reverse();
        var tags: Tags = {};
        var role;

        for (var key in way.tags) {
            tags[reverseKey(key)] = reverseValue(key, way.tags[key], false, way.tags);
        }

        graph.parentRelations(way).forEach(function(relation) {
            relation.members.forEach(function(member, index) {
                if (member.id === way.id && (role = roleReplacements[member.role])) {
                    relation = relation.updateMember({role: role}, index);
                    graph = graph.replace(relation);
                }
            });
        });

        // Reverse any associated directions on nodes on the way and then replace
        // the way itself with the reversed node ids and updated way tags
        return reverseNodeTags(graph, nodes)
            .replace(way.update({nodes: nodes, tags: tags}));
    }


    const action: ActionReverse = function(graph) {
        var entity = graph.entity(entityID);
        if (entity.type === 'way') {
            return reverseWay(graph, entity);
        }
        return reverseNodeTags(graph, [entityID]);
    };

    action.disabled = function(graph) {
        var entity = graph.hasEntity(entityID);
        if (!entity || entity.type === 'way') return false;

        for (var key in entity.tags) {
            var value = entity.tags[key];
            if (reverseKey(key) !== key || reverseValue(key, value, true, entity.tags) !== value) {
                return false;
            }
        }


        // exception for features whose presets have a direction
        // field - they're flipable even if they don't have a
        // direction tag.
        if (supportsDirectionField(entity, graph)) return false;

        return 'nondirectional_node';
    };

    action.entityID = function() {
        return entityID;
    };

    return action;
}
