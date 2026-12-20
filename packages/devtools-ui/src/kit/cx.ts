/** Joins truthy class names. Stands in for Vue's `:class` array/object syntax. */
export function cx(
    ...values: (false | null | string | undefined)[]
): string | undefined {
    const joined = values.filter(Boolean).join(' ');
    return joined || undefined;
}
