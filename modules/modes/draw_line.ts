import { t } from '../core/localizer';
import { behaviorDrawWay } from '../behavior/draw_way';
import type { coreContext, coreGraph } from '../core';
import type { WayId } from '../osm';
import type { Mode } from '../core/context';
import type { Affix } from '../osm/way';

export function modeDrawLine(context: coreContext, wayID: WayId, startGraph: coreGraph, button?: string, affix?: Affix, continuing?: boolean) {
    const mode: Mode = function() {};
    mode.button = button;
    mode.id = 'draw-line';

    var behavior = behaviorDrawWay(context, wayID, mode, startGraph)
        .on('rejectedSelfIntersection.modeDrawLine', function() {
            context.ui().flash
                .iconName('#iD-icon-no')
                .label(t.append('self_intersection.error.lines'))();
        });

    mode.wayID = wayID;

    mode.isContinuing = continuing;

    mode.enter = function() {
        behavior
            .nodeIndex(affix === 'prefix' ? 0 : undefined);

        context.install(behavior);
    };

    mode.exit = function() {
        context.uninstall(behavior);
    };

    mode.selectedIDs = function() {
        return [wayID];
    };

    mode.activeID = function() {
        return behavior?.activeID();
    };

    return mode;
}
