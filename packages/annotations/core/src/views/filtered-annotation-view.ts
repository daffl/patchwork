import { type Ref } from "@automerge/automerge-repo";
import EventEmitter from "eventemitter3";
import { AnnotationType, AnnotationValue } from "../annotation-type";
import {
  AnnotationChange,
  AnnotationEvents,
  AnnotationFilter,
  AnnotationSource,
} from "../types";
import { filterAnnotationChange, isChangeEmpty } from "../utils";
import { AnnotationsOfType } from "./annotations-of-type";
import { AnnotationsOnRef } from "./annotations-on-ref";

/**
 * FinalizationRegistry for automatic cleanup of FilteredAnnotationView instances.
 * Ensures subscriptions are cleaned up when views are garbage collected.
 */
const viewCleanupRegistry = new FinalizationRegistry<() => void>((cleanup) =>
  cleanup()
);

/**
 * A generic filtered view of annotations based on a predicate.
 * Cannot add or remove annotations, but can further filter with ofType, onRef, etc.
 * Uses lazy iteration - no intermediate data structures are created.
 */
export class FilteredAnnotationView
  extends EventEmitter<AnnotationEvents>
  implements AnnotationSource
{
  #source: AnnotationSource;
  #filter: AnnotationFilter;
  #listeners = new Set<(value: FilteredAnnotationView) => void>();

  constructor(source: AnnotationSource, filter: AnnotationFilter) {
    super();
    this.#source = source;
    this.#filter = filter;
    const unsubscribe = this.#setupSubscription();
    viewCleanupRegistry.register(this, unsubscribe);
  }

  get value(): FilteredAnnotationView {
    return this;
  }

  get lc(): number {
    return this.#listeners.size;
  }

  get(): FilteredAnnotationView {
    return this;
  }

  listen(callback: (value: FilteredAnnotationView) => void): () => void {
    this.#listeners.add(callback);
    return () => {
      this.#listeners.delete(callback);
    };
  }

  subscribe(callback: (value: FilteredAnnotationView) => void): () => void {
    const unsub = this.listen(callback);
    callback(this);
    return unsub;
  }

  notify(): void {
    for (const cb of this.#listeners) {
      cb(this);
    }
  }

  #setupSubscription(): () => void {
    const handleChange = (change: AnnotationChange) => {
      const filteredChange = filterAnnotationChange(change, this.#filter);

      if (!isChangeEmpty(filteredChange)) {
        this.emit("change", filteredChange);
        this.notify();
      }
    };

    this.#source.on("change", handleChange);
    return () => this.#source.off("change", handleChange);
  }

  /**
   * Filter by annotation type
   */
  ofType<T>(type: AnnotationType<T>): AnnotationsOfType<T> {
    return new AnnotationsOfType(this, type);
  }

  /**
   * Filter by exact ref match
   */
  onRef<T>(ref: Ref<T>): AnnotationsOnRef<T> {
    return new AnnotationsOnRef(this, ref);
  }

  /**
   * Filter to direct children of a ref (for arrays/text)
   */
  onChildrenOf(ref: Ref): FilteredAnnotationView {
    return new FilteredAnnotationView(this, (otherRef, _) =>
      otherRef.isChildOf(ref)
    );
  }

  /**
   * Filter to the subtree under a ref (ref itself and all descendants)
   */
  onPartOf(ref: Ref<any>): FilteredAnnotationView {
    return new FilteredAnnotationView(this, (otherRef, _) =>
      ref.contains(otherRef)
    );
  }

  /**
   * @hidden
   * Lookup the first annotation value for a ref and type
   */
  lookup<T>(ref: Ref<any>, type: AnnotationType<T>): T | undefined {
    for (const [, annotation] of this.#source.entriesOnRef(ref)) {
      if (!this.#filter(ref, annotation)) continue;

      if (annotation.type.id === type.id) {
        return annotation.value as T;
      }
    }
    return undefined;
  }

  /**
   * @hidden
   * Lookup all annotation values for a ref and type
   */
  lookupAll<T>(ref: Ref<any>, type: AnnotationType<T>): T[] {
    const result: T[] = [];
    for (const [, annotation] of this.#source.entriesOnRef(ref)) {
      if (!this.#filter(ref, annotation)) continue;

      if (annotation.type.id === type.id) {
        result.push(annotation.value as T);
      }
    }
    return result;
  }

  /**
   * @hidden
   * Iterator for all annotations of a specific type
   */
  *entriesOfType<T>(
    type: AnnotationType<T>
  ): Iterable<[Ref<any>, AnnotationValue<T>]> {
    for (const [ref, annotation] of this.#source.entriesOfType(type)) {
      if (this.#filter(ref, annotation as AnnotationValue<any>)) {
        yield [ref, annotation];
      }
    }
  }

  /**
   * @hidden
   * Iterator for all annotations on a specific ref
   */
  *entriesOnRef(ref: Ref<any>): Iterable<[Ref<any>, AnnotationValue<any>]> {
    for (const [r, annotation] of this.#source.entriesOnRef(ref)) {
      if (this.#filter(r, annotation)) {
        yield [r, annotation];
      }
    }
  }

  /**
   * Iterator for all unique refs that have annotations matching the filter
   */
  get refs(): Iterable<Ref<any>> {
    const self = this;
    return {
      *[Symbol.iterator]() {
        const seenRefs = new Set<Ref<any>>();

        for (const [ref, annotation] of self.#source) {
          if (self.#filter(ref, annotation) && !seenRefs.has(ref)) {
            seenRefs.add(ref);
            yield ref;
          }
        }
      },
    };
  }

  /**
   * Make the view iterable
   * Filters the source's iterator by the predicate
   */
  *[Symbol.iterator](): Iterator<[Ref<any>, AnnotationValue<any>]> {
    for (const [ref, annotation] of this.#source) {
      if (this.#filter(ref, annotation)) {
        yield [ref, annotation];
      }
    }
  }
}
