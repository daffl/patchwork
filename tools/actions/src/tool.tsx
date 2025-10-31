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
  type Action,
  type Plugin,
} from "@patchwork/plugins";
import React, { useState, useEffect } from "react";
import { z } from "zod";
import {
  getZodSchemaFields,
  unwrapZodType,
  getZodDefaults,
  getZodEnumValues,
} from "./zod-utils";

type PatchworkDoc = {
  "@patchwork"?: {
    type: string;
  };
  [key: string]: unknown;
};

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
  const handle = useDocHandle<PatchworkDoc>(docUrl, { suspense: true });
  const [doc] = useDocument<PatchworkDoc>(docUrl, { suspense: true });

  const dataTypeId: string = handle.doc()["@patchwork"]?.type || "*";
  const repo = useRepo();

  const { plugins: actions } = useMatchingPluginDescriptions<Action>({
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
        const plugin = getPlugin<Action>("patchwork:action", action.id);
        if (plugin?.module.argsSchema) {
          const schema = plugin.module.argsSchema(doc);
          defaults[action.id] = getZodDefaults(schema);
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
        {actions.map((action) => {
          if (!applicableActions.has(action.id)) return null;

          const plugin = getPlugin<Action>("patchwork:action", action.id);
          if (!plugin) return null;

          return (
            <ActionButton
              key={action.id}
              name={action.name}
              plugin={plugin}
              doc={doc}
              args={actionArgs[action.id] ?? {}}
              onArgsChange={(args) =>
                setActionArgs({ ...actionArgs, [action.id]: args })
              }
              onSubmit={(args) => handleAction(action.id, args)}
            />
          );
        })}
      </div>
    </div>
  );
}

interface FormFieldProps {
  fieldKey: string;
  zodType: any;
  value: any;
  onChange: (value: any) => void;
}

const FormField: React.FC<FormFieldProps> = ({
  fieldKey,
  zodType,
  value,
  onChange,
}) => {
  const innerType = unwrapZodType(zodType);
  const typeName = innerType.type;
  const description = zodType.description || innerType.description;
  const enumValues = getZodEnumValues(zodType);

  return (
    <div className="field-group">
      <label className="field-label">
        {fieldKey}
        {description && (
          <span className="field-description"> ({description})</span>
        )}
      </label>

      {enumValues ? (
        <select
          value={value ?? enumValues[0]}
          onChange={(e) => onChange(e.target.value)}
          className="field-input"
        >
          {enumValues.map((enumValue) => (
            <option key={enumValue} value={enumValue}>
              {enumValue}
            </option>
          ))}
        </select>
      ) : typeName === "string" ? (
        <input
          type="text"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className="field-input"
        />
      ) : typeName === "number" ? (
        <input
          type="number"
          value={value ?? ""}
          onChange={(e) => onChange(Number(e.target.value))}
          className="field-input"
        />
      ) : typeName === "boolean" ? (
        <input
          type="checkbox"
          checked={value ?? false}
          onChange={(e) => onChange(e.target.checked)}
          className="field-checkbox"
        />
      ) : (
        <div className="field-unsupported">Unsupported type: {typeName}</div>
      )}
    </div>
  );
};

interface ActionButtonProps {
  name: string;
  plugin: Action;
  doc: PatchworkDoc;
  args: Record<string, any>;
  onArgsChange: (args: Record<string, any>) => void;
  onSubmit: (args: Record<string, any>) => void;
}

const ActionButton: React.FC<ActionButtonProps> = ({
  name,
  plugin,
  doc,
  args,
  onArgsChange,
  onSubmit,
}) => {
  if (!plugin.module.argsSchema) {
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

  const schema = plugin.module.argsSchema(doc);
  const fields = getZodSchemaFields(schema);

  return (
    <div className="action-card">
      <div className="action-header">
        <h3 className="action-title">{name}</h3>
        <button onClick={() => onSubmit(args)} className="action-button">
          Execute
        </button>
      </div>
      <div className="action-fields">
        {fields.map(([key, zodType]: [string, any]) => (
          <FormField
            key={key}
            fieldKey={key}
            zodType={zodType}
            value={args[key]}
            onChange={(value) => onArgsChange({ ...args, [key]: value })}
          />
        ))}
      </div>
    </div>
  );
};
