import { type Ref } from "@automerge/automerge-repo";
import EventEmitter from "eventemitter3";
import { AnnotationType, AnnotationValue } from "../annotation-type";
import {
  Annotation,
  AnnotationChange,
  AnnotationEvents,
  AnnotationSource,
} from "../types";
import { filterAnnotationChange, isChangeEmpty } from "../utils";

/**
 * FinalizationRegistry for automatic cleanup of AnnotationsOnRef instances.
 * Ensures subscriptions are cleaned up when views are garbage collected.
 */
const viewCleanupRegistry = new FinalizationRegistry<() => void>((cleanup) =>
  cleanup()
);

/**
 * Annotations filtered by ref
 * Allows lookup by type
 */
export class AnnotationsOnRef<T = unknown>
  extends EventEmitter<AnnotationEvents>
  implements AnnotationSource<T>
{
  #source: AnnotationSource;
  #ref: Ref<T>;
  #listeners = new Set<(value: AnnotationsOnRef<T>) => void>();

  constructor(source: AnnotationSource, ref: Ref<T>) {
    super();
    this.#source = source;
    this.#ref = ref;
    const unsubscribe = this.#setupSubscription();
    viewCleanupRegistry.register(this, unsubscribe);
  }

  get value(): AnnotationsOnRef<T> {
    return this;
  }

  get lc(): number {
    return this.#listeners.size;
  }

  get(): AnnotationsOnRef<T> {
    return this;
  }

  listen(callback: (value: AnnotationsOnRef<T>) => void): () => void {
    this.#listeners.add(callback);
    return () => {
      this.#listeners.delete(callback);
    };
  }

  subscribe(callback: (value: AnnotationsOnRef<T>) => void): () => void {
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
      const filteredChange = filterAnnotationChange(change, (ref) =>
        ref.isEquivalent(this.#ref as Ref<any>)
      );
      if (!isChangeEmpty(filteredChange)) {
        this.emit("change", filteredChange);
        this.notify();
      }
    };

    this.#source.on("change", handleChange);
    return () => this.#source.off("change", handleChange);
  }

  /**
   * Lookup the first annotation value for a type
   */
  lookup<U>(type: AnnotationType<U>): U | undefined {
    for (const [, annotation] of this.#source.entriesOnRef(this.#ref)) {
      if (annotation.type.id === type.id) {
        return annotation.value as U;
      }
    }
    return undefined;
  }

  /**
   * Lookup all annotation values for a type
   */
  lookupAll<U>(type: AnnotationType<U>): U[] {
    const result: U[] = [];
    for (const [, annotation] of this.#source.entriesOnRef(this.#ref)) {
      if (annotation.type.id === type.id) {
        result.push(annotation.value as U);
      }
    }
    return result;
  }

  /**
   * Iterator for all annotations of a specific type
   */
  *entriesOfType<U>(
    type: AnnotationType<U>
  ): Iterable<[Ref<any>, AnnotationValue<U>]> {
    for (const [, annotation] of this.#source.entriesOnRef(this.#ref)) {
      if (annotation.type.id === type.id) {
        yield [this.#ref, annotation as AnnotationValue<U>];
      }
    }
  }

  /**
   * Iterator for all annotations on a specific ref
   */
  *entriesOnRef(ref: Ref<any>): Iterable<[Ref<any>, AnnotationValue<any>]> {
    // Only yield if requested ref is equivalent to our filtered ref
    if (ref.isEquivalent(this.#ref as Ref<any>)) {
      yield* this.#source.entriesOnRef(ref);
    }
  }

  /**
   * Iterator for all refs (only yields the single ref this view is filtered to)
   */
  get refs(): Iterable<Ref<T>> {
    const ref = this.#ref;
    return {
      *[Symbol.iterator]() {
        yield ref;
      },
    };
  }

  /**
   * Make the view iterable
   * Uses source's entriesOnRef for efficient iteration by ref
   */
  *[Symbol.iterator](): Iterator<Annotation<T, any>> {
    for (const [, annotation] of this.#source.entriesOnRef(this.#ref)) {
      yield [this.#ref, annotation];
    }
  }
}
