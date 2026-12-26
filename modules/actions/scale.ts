import type { Action } from '../core/history';
import type { Projection } from '../geo/raw_mercator';
import type { Vec2 } from '../geo/vector';
import type { EntityId } from '../osm';
import { utilGetAllNodes } from '../util';

export function actionScale(ids: EntityId[], pivotLoc: Vec2, scaleFactor: number | Vec2, projection: Projection): Action {
    const [scaleX, scaleY] = typeof scaleFactor === 'number' ? [scaleFactor, scaleFactor] : scaleFactor;

    return function(graph) {
        return graph.update(function(graph) {
            utilGetAllNodes(ids, graph).forEach(function(node) {
                const point = projection(node.loc);
                const loc = projection.invert([
                    pivotLoc[0] + scaleX * (point[0] - pivotLoc[0]),
                    pivotLoc[1] + scaleY * (point[1] - pivotLoc[1])
                ]);
                if (scaleX === 1) loc[0] = node.loc[0];
                if (scaleY === 1) loc[1] = node.loc[1];
                graph = graph.replace(node.move(loc));
            });
        });
    };
}
