declare global {
  declare var iD: typeof import('.');
  declare var VITEST: true;

  declare type TagKey = string;
  declare type TagValue = string;
  declare type TagValueUpdate = string | undefined;
  declare type Tags = { [key: TagKey]: TagValue };
  declare type TagsMulti = { [key: TagKey]: TagValue | TagValue[] };
  declare type TagsUpdate = { [key: TagKey]: TagValueUpdate };

  /**
   * A class method that acts as both a getter and a
   * setter, depending on the number of arguments.
   */
  declare type GetSet<This, T> = {
    (value: T): This;
    (): T;
  }

  declare type Callback<T> = {
    (error: Error, data?: undefined): void;
    (error: null, data: T): void;
  };

  declare namespace iD {
    /** @deprecated - import coreContext directly */
    export type Context = ReturnType<typeof iD.coreContext>;

    /** @deprecated - import coreGraph directly */
    export type Graph = import('./core/graph').coreGraph;

    /** @deprecated - import OsmEntity directly */
    export type OsmEntity = import('./osm/abstract-entity').OsmEntity;
  }

  declare namespace d3 {
    export type Selection<T = HTMLElement> = import('d3-selection').Selection<
      T,
      any,
      any,
      unknown
    >;

    export type Selector = <T extends HTMLElement>(selection: Selection<T>) => void;
  }

    interface ObjectConstructor {
        // custom overload so that `Object.keys(Record<T, …>)` returns `T[]`
        keys<T>(o: T extends Partial<Record<infer K, unknown>> ? [K] extends [string] ? T : never : never): (keyof T)[];
    }

    // override to make Array#filter(Boolean) work,
    // from https://github.com/mattpocock/ts-reset
    type NonFalsy<T> = T extends false | 0 | 0n | '' | null | undefined ? never : T;
    interface Array<T> {
        filter<S extends T>(predicate: BooleanConstructor, thisArg?: any): NonFalsy<S>[];
    }

    interface ParentNode extends Node {
        /** used internally by d3 to store the values passed to `.data()` */
        __data__: any;
    }

    interface Window {
        mapillary: typeof import('mapillary-js');
    }
    declare const mapillary: Window['mapillary'];
}

export {};
