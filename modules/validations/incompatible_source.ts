import { t } from '../core/localizer';
import { utilDisplayLabel } from '../util/utilDisplayLabel';
import { validationIssue, validationIssueFix } from '../core/validation';
import type { CreateValidator, Validator } from '../core/validation/models';

const incompatibleRules = [
  {
    id: 'amap',
    regex: /(^amap$|^amap\.com|autonavi|mapabc|高德)/i,
    exceptRegex: /高德([路山桥街巷]|大道)/i
  },
  {
    id: 'baidu',
    regex: /(baidu|mapbar|百度)/i
  },
  {
    id: 'google',
    // `goo.gl` is Google's own link shortener. Third parties have not been able
    // to create links on it since 2019, while Google products still generate
    // them (`maps.app.goo.gl`), so a shortlink in a source is a Google source.
    regex: /(google|\bgoo\.gl\b)/i,
    exceptRegex: /((books|drive|sites)\.(google|goo\.gl)|google\s?(books|drive|plus))|(esri\/Google_(Africa|Open)_Buildings)/i
  }
];

/**
 * @param str String (e.g. tag value) to check for incompatible sources
 */
export function getIncompatibleSources(str: string) {
  return incompatibleRules
    .filter(rule =>
      rule.regex.test(str) &&
      !rule.exceptRegex?.test(str)
    );
}

export const validationIncompatibleSource: CreateValidator = () => {
  const type = 'incompatible_source';

  const validation: Validator = function checkIncompatibleSource(entity) {
    const entitySources = entity.tags && entity.tags.source && entity.tags.source.split(';');
    if (!entitySources) return [];

    const entityID = entity.id;

    return entitySources
      .flatMap(source => getIncompatibleSources(source)
        .map(matchRule => new validationIssue({
          type: type,
          severity: 'warning',
          message: (context) => {
            const entity = context.hasEntity(entityID);
            return entity ? t.append('issues.incompatible_source.feature.message', {
              feature: utilDisplayLabel(entity, context.graph(), true /* verbose */),
              value: source
            }) : null;
          },
          reference: getReference(matchRule.id),
          entityIds: [entityID],
          hash: source,
          dynamicFixes: () => {
            return [
              new validationIssueFix({ title: t.append('issues.fix.remove_proprietary_data.title') })
            ];
          }
        }))
      );

      function getReference(id: string) {
        return function showReference(selection: d3.Selection) {
          selection.selectAll('.issue-reference')
            .data([0])
            .enter()
            .append('div')
            .attr('class', 'issue-reference')
            .call(t.append(`issues.incompatible_source.reference.${id}`));
        };
      }
    };

    validation.type = type;

    return validation;
};
