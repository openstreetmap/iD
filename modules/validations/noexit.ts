import { actionChangeTags } from '../actions/change_tags';
import { t } from '../core/localizer';
import { utilDisplayLabel } from '../util/utilDisplayLabel';
import { validationIssue, validationIssueFix } from '../core/validation';
import type { CreateValidator, Validator } from '../core/validation/models';

export const validationNoexit: CreateValidator = () => {
    const type = 'noexit';

    const validation: Validator = function checkNoexit(entity, graph) {
        if (entity.type !== 'node' || entity.tags.noexit !== 'yes') return [];

        const highwayWays = graph.parentWays(entity)
            .filter(way => way.tags.highway && way.tags.highway !== 'no');

        const isConnectedToMultipleHighways = highwayWays.length >= 2;
        const isInteriorHighwayNode = highwayWays.length === 1 &&
            (highwayWays[0].isClosed() ||
                (highwayWays[0].first() !== entity.id && highwayWays[0].last() !== entity.id));

        if (!isConnectedToMultipleHighways && !isInteriorHighwayNode) return [];

        return [new validationIssue({
            type: type,
            subtype: 'default',
            severity: 'warning',
            message: function(context) {
                const entity = context.hasEntity(this.entityIds[0]);
                return entity ? t.append('issues.noexit.message', {
                    feature: utilDisplayLabel(entity, context.graph()),
                    tag: 'noexit=yes'
                }) : '';
            },
            reference: showReference,
            entityIds: [entity.id],
            dynamicFixes: () => [
                new validationIssueFix({
                    icon: 'iD-operation-delete',
                    title: t.append('issues.fix.remove_named_tag.title', { tag: 'noexit' }),
                    onClick: function(context) {
                        const entityId = this.issue!.entityIds[0];
                        const entity = context.entity(entityId);
                        const tags = { ...entity.tags };
                        delete tags.noexit;
                        context.perform(
                            actionChangeTags(entityId, tags),
                            t('issues.fix.remove_named_tag.annotation', { tag: 'noexit' })
                        );
                    }
                })
            ]
        })];

        function showReference(selection: d3.Selection) {
            selection.selectAll('.issue-reference')
                .data([0])
                .enter()
                .append('div')
                .attr('class', 'issue-reference')
                .call(t.append('issues.noexit.reference'));
        }
    };

    validation.type = type;

    return validation;
};
