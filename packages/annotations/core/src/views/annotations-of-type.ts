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
 * FinalizationRegistry for automatic cleanup of AnnotationsOfType instances.
 * Ensures subscriptions are cleaned up when views are garbage collected.
 */
const viewCleanupRegistry = new FinalizationRegistry<() => void>((cleanup) =>
  cleanup()
);

/**
 * Annotations filtered by type
 * Allows lookup by ref
 */
export class AnnotationsOfType<T>
  extends EventEmitter<AnnotationEvents>
  implements AnnotationSource<unknown, T>
{
  #source: AnnotationSource;
  #type: AnnotationType<T>;
  #listeners = new Set<(value: AnnotationsOfType<T>) => void>();

  constructor(source: AnnotationSource, type: AnnotationType<T>) {
    super();
    this.#source = source;
    this.#type = type;
    const unsubscribe = this.#setupSubscription();
    viewCleanupRegistry.register(this, unsubscribe);
  }

  get value(): AnnotationsOfType<T> {
    return this;
  }

  get lc(): number {
    return this.#listeners.size;
  }

  get(): AnnotationsOfType<T> {
    return this;
  }

  listen(callback: (value: AnnotationsOfType<T>) => void): () => void {
    this.#listeners.add(callback);
    return () => {
      this.#listeners.delete(callback);
    };
  }

  subscribe(callback: (value: AnnotationsOfType<T>) => void): () => void {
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
      const filteredChange = filterAnnotationChange(
        change,
        (_, annotation) => annotation.type.id === this.#type.id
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
   * Lookup the first annotation value for a ref
   */
  lookup(ref: Ref<any>): T | undefined {
    for (const [entryRef, annotation] of this.#source.entriesOfType(
      this.#type
    )) {
      if (entryRef === ref) {
        return annotation.value;
      }
    }
    return undefined;
  }

  /**
   * Lookup all annotation values for a ref
   */
  lookupAll(ref: Ref<any>): T[] {
    const result: T[] = [];
    for (const [entryRef, annotation] of this.#source.entriesOfType(
      this.#type
    )) {
      if (entryRef === ref) {
        result.push(annotation.value);
      }
    }
    return result;
  }

  /**
   * Iterator for all unique refs that have annotations of this type
   */
  get refs(): Iterable<Ref<any>> {
    const source = this.#source;
    const type = this.#type;
    return {
      *[Symbol.iterator]() {
        const seenRefs = new Set<Ref<any>>();

        for (const [ref] of source.entriesOfType(type)) {
          if (!seenRefs.has(ref)) {
            seenRefs.add(ref);
            yield ref;
          }
        }
      },
    };
  }

  /**
   * Iterator for all annotations of a specific type
   */
  *entriesOfType<U>(
    type: AnnotationType<U>
  ): Iterable<[Ref<any>, AnnotationValue<U>]> {
    // Only yield if requested type matches our filtered type
    if (type.id === this.#type.id) {
      yield* this.#source.entriesOfType(type);
    }
  }

  /**
   * Iterator for all annotations on a specific ref
   */
  *entriesOnRef(ref: Ref<any>): Iterable<[Ref<any>, AnnotationValue<any>]> {
    for (const [r, annotation] of this.#source.entriesOnRef(ref)) {
      if (annotation.type.id === this.#type.id) {
        yield [r, annotation];
      }
    }
  }

  /**
   * Make the view iterable
   * Uses source's entriesOfType for efficient iteration by type
   */
  *[Symbol.iterator](): Iterator<Annotation<unknown, T>> {
    for (const entry of this.#source.entriesOfType(this.#type)) {
      yield entry;
    }
  }
}
