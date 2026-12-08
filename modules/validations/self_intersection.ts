import { geoLineIntersection, geoVecEqual } from '../geo';
import { t } from '../core/localizer';
import { utilDisplayLabel } from '../util/utilDisplayLabel';
import { validationIssue, validationIssueFix } from '../core/validation';
import type { CreateValidator, Validator } from '../core/validation/models';
import type { osmNode, osmWay } from '../osm';
import type { Vec2 } from '../geo/vector';

const ENDPOINT_EPSILON = 1e-8;

function findSelfIntersectionLoc(way: osmWay, nodes: osmNode[]): Vec2 | null {
    for (let i = 0; i < nodes.length - 3; i++) {
        const n1 = nodes[i];
        const n2 = nodes[i + 1];
        const seg1: [Vec2, Vec2] = [n1.loc, n2.loc];

        for (let j = i + 2; j < nodes.length - 1; j++) {
            if (way.isClosed() && i === 0 && j === nodes.length - 2) continue;

            const nA = nodes[j];
            const nB = nodes[j + 1];
            if (nA.id === n1.id || nA.id === n2.id || nB.id === n1.id || nB.id === n2.id) {
                continue;
            }

            const seg2: [Vec2, Vec2] = [nA.loc, nB.loc];
            if (geoVecEqual(seg1[0], seg2[0]) || geoVecEqual(seg1[0], seg2[1]) ||
                geoVecEqual(seg1[1], seg2[0]) || geoVecEqual(seg1[1], seg2[1])) {
                continue;
            }

            const hit = geoLineIntersection(seg1, seg2);
            if (!hit) continue;

            if (geoVecEqual(seg1[0], hit, ENDPOINT_EPSILON) ||
                geoVecEqual(seg1[1], hit, ENDPOINT_EPSILON) ||
                geoVecEqual(seg2[0], hit, ENDPOINT_EPSILON) ||
                geoVecEqual(seg2[1], hit, ENDPOINT_EPSILON)) {
                continue;
            }

            return hit;
        }
    }

    return null;
}

export const validationSelfIntersection: CreateValidator = () => {
    const type = 'self_intersection';

    const validation: Validator = function checkSelfIntersection(entity, graph) {
        if (entity.type !== 'way' || entity.nodes.length < 4) return [];

        const nodes: osmNode[] = [];
        for (const nodeId of entity.nodes) {
            const node = graph.hasEntity<osmNode>(nodeId);
            if (!node) return [];
            nodes.push(node);
        }

        const crossPoint = findSelfIntersectionLoc(entity, nodes);
        if (!crossPoint) return [];

        const subtype = entity.geometry(graph) === 'area' ? 'area' : 'line';

        return [new validationIssue({
            type,
            subtype,
            severity: 'warning',
            message: function(context) {
                const target = context.hasEntity(this.entityIds[0]);
                return target ? t.append(`issues.${type}.message`, {
                    feature: utilDisplayLabel(target, context.graph())
                }) : '';
            },
            reference: showReference,
            entityIds: [entity.id],
            loc: crossPoint,
            dynamicFixes: () => [
                new validationIssueFix({
                    icon: 'iD-operation-move',
                    title: t.append('issues.fix.reposition_feature.title')
                })
            ]
        })];

        function showReference(selection: d3.Selection) {
            selection.selectAll('.issue-reference')
                .data([0])
                .enter()
                .append('div')
                .attr('class', 'issue-reference')
                .call(t.append(`issues.${type}.${subtype}.reference`));
        }
    };

    validation.type = type;

    return validation;
};
