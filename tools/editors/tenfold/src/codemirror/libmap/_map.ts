const declarations = import.meta.glob("./*.d.ts", {
  eager: false,
  query: "raw",
});

export default new Map(
  await Promise.all(
    Object.entries(declarations).map(([key, value]) =>
      value().then((v) => [key, (v as { default: string }).default] as const)
    )
  )
);
