import type { AutomergeUrl } from "@automerge/automerge-repo";
import {
  useDocHandle,
  useDocument,
  useRepo,
} from "@automerge/automerge-repo-react-hooks";
import {
  getMatchingPlugins,
  getPlugin,
  onPluginsChange,
  type Plugin,
} from "@patchwork/plugins";
import React, { useState, useEffect } from "react";
import { z } from "zod";

/**
 * Hook to get all plugin descriptions that match certain criteria
 * Similar to getMatchingPlugins but reactive to plugin registry changes
 */
function useMatchingPluginDescriptions<T extends Plugin>({
  pluginType,
  matchField,
  matchValue,
  sortField,
}: {
  pluginType: string;
  matchField: keyof T;
  matchValue: string | undefined;
  sortField?: keyof T;
}): {
  plugins: T[];
  error: Error | undefined;
} {
  const [result, setResult] = useState<{
    plugins: T[];
    error: Error | undefined;
  }>({ plugins: [], error: undefined });

  useEffect(() => {
    // Get initial plugins
    setResult(
      getMatchingPlugins<T>({ pluginType, matchField, matchValue, sortField })
    );

    // Subscribe to plugin changes
    const unsubscribe = onPluginsChange<T>(pluginType, () => {
      setResult(
        getMatchingPlugins<T>({
          pluginType,
          matchField,
          matchValue,
          sortField,
        })
      );
    });

    return () => unsubscribe();
  }, [pluginType, matchField, matchValue, sortField]);

  return result;
}

export function ActionsTool({ docUrl }: { docUrl: AutomergeUrl }) {
  const handle = useDocHandle<any>(docUrl, { suspense: true });
  const [doc] = useDocument<any>(docUrl, { suspense: true });

  const dataTypeId: string = handle.doc()["@patchwork"]?.type || "*";
  const repo = useRepo();

  console.log("dataTypeId", dataTypeId);

  // TODO: types for Actions
  const { plugins: actions } = useMatchingPluginDescriptions<any>({
    pluginType: "patchwork:action",
    matchField: "supportedDataTypes",
    matchValue: dataTypeId,
  });

  const [actionArgs, setActionArgs] = useState<
    Record<string, Record<string, any>>
  >({});
  const [applicableActions, setApplicableActions] = useState<Set<string>>(
    new Set()
  );
  const [error, setError] = useState<string | null>(null);

  const handleAction = async (pluginId: string, args?: Record<string, any>) => {
    try {
      setError(null);
      const plugin = getPlugin<any>("patchwork:action", pluginId);

      if (!plugin) {
        setError(`Plugin ${pluginId} not found`);
        return;
      }

      if (plugin.module.argsSchema) {
        // argsSchema is a function that takes doc
        const schema = plugin.module.argsSchema(doc);

        // Validate args with Zod schema
        const validatedArgs = schema.parse(args);
        plugin.module.default(handle, repo, validatedArgs);
      } else {
        plugin.module.default(handle, repo);
      }
    } catch (err: unknown) {
      if (err instanceof z.ZodError) {
        setError(
          err.issues
            .map(
              (issue: z.ZodIssue) => `${issue.path.join(".")}: ${issue.message}`
            )
            .join(", ")
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(String(err));
      }
    }
  };

  // Initialize default values for all actions with schemas
  useEffect(() => {
    const initDefaults = () => {
      const defaults: Record<string, Record<string, any>> = {};
      for (const action of actions) {
        const plugin = getPlugin<any>("patchwork:action", action.id);
        if (plugin?.module.argsSchema) {
          const shape = plugin.module.argsSchema(doc)._def.shape;
          console.log(action.id, "shape", shape);
          const actionDefaults: Record<string, any> = {};
          for (const [key, value] of Object.entries(shape)) {
            const def = (value as any)._def;
            if (def.defaultValue !== undefined) {
              actionDefaults[key] = def.defaultValue;
            }
          }
          defaults[action.id] = actionDefaults;
        }
      }
      setActionArgs(defaults);
    };
    initDefaults();
  }, [actions, doc]);

  // Determine which actions are applicable given the state of the doc
  useEffect(() => {
    const updateApplicableActions = () => {
      const applicable = new Set<string>();
      for (const action of actions) {
        const plugin = getPlugin<any>("patchwork:action", action.id);
        if (
          plugin &&
          (!plugin.module.isApplicable ||
            plugin.module.isApplicable(doc, handle))
        ) {
          applicable.add(action.id);
        }
      }
      setApplicableActions(applicable);
    };
    updateApplicableActions();
  }, [actions, doc, handle]);

  return (
    <div className="actions-container">
      {error && <div className="error-message">{error}</div>}

      <div className="actions-list">
        {actions.map((action) =>
          applicableActions.has(action.id) ? (
            <ActionButton
              key={action.id}
              pluginId={action.id}
              name={action.name}
              doc={doc}
              args={actionArgs[action.id] ?? {}}
              onArgsChange={(args) =>
                setActionArgs({ ...actionArgs, [action.id]: args })
              }
              onSubmit={(args) => handleAction(action.id, args)}
            />
          ) : null
        )}
      </div>

      {/* <div className="doc-embed-container">
        <patchwork-embed doc-url={docUrl} />
      </div> */}
    </div>
  );
}

const ActionButton: React.FC<{
  pluginId: string;
  name: string;
  doc: any;
  args: Record<string, any>;
  onArgsChange: (args: Record<string, any>) => void;
  onSubmit: (args: Record<string, any>) => void;
}> = ({ pluginId, name, doc, args, onArgsChange, onSubmit }) => {
  const [plugin, setPlugin] = useState<any>(null);

  useEffect(() => {
    const p = getPlugin<any>("patchwork:action", pluginId);
    setPlugin(p);
  }, [pluginId]);

  if (!plugin?.module.argsSchema) {
    // No args, just a button in a card
    return (
      <div className="action-card">
        <div className="action-header">
          <h3 className="action-title">{name}</h3>
          <button onClick={() => onSubmit({})} className="action-button">
            Execute
          </button>
        </div>
      </div>
    );
  }

  const shape = plugin.module.argsSchema(doc)._def.shape;
  const fields = Object.entries(shape);

  return (
    <div className="action-card">
      <div className="action-header">
        <h3 className="action-title">{name}</h3>
        <button onClick={() => onSubmit(args)} className="action-button">
          Execute
        </button>
      </div>
      <div className="action-fields">
        {fields.map(([key, zodType]: [string, any]) => {
          // Unwrap ZodDefault, ZodOptional, ZodEffects, etc. to get to the base type
          let innerType = zodType;
          while (innerType._def.innerType || innerType._def.schema) {
            innerType = innerType._def.innerType || innerType._def.schema;
          }

          const typeName = innerType.type;
          const description = zodType.description || innerType.description;

          return (
            <div key={key} className="field-group">
              <label className="field-label">
                {key}
                {description && (
                  <span className="field-description"> ({description})</span>
                )}
              </label>

              {typeName === "string" ? (
                <input
                  type="text"
                  value={args[key] ?? ""}
                  onChange={(e) =>
                    onArgsChange({ ...args, [key]: e.target.value })
                  }
                  className="field-input"
                />
              ) : typeName === "number" ? (
                <input
                  type="number"
                  value={args[key] ?? ""}
                  onChange={(e) =>
                    onArgsChange({ ...args, [key]: Number(e.target.value) })
                  }
                  className="field-input"
                />
              ) : typeName === "boolean" ? (
                <input
                  type="checkbox"
                  checked={args[key] ?? false}
                  onChange={(e) =>
                    onArgsChange({ ...args, [key]: e.target.checked })
                  }
                  className="field-checkbox"
                />
              ) : (
                <div className="field-unsupported">
                  Unsupported type: {typeName}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
