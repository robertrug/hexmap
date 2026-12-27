/** Two letters: of the first two words, or the first two of the only word. */
export function initials(label: string): string {
    const words = label.trim().split(/\s+/);
    const letters = words.length > 1 ? words.slice(0, 2).map((word) => [...word][0]) : [...words[0]!].slice(0, 2);
    return letters.join("");
}

/**
 * The letters for each name. Names with the same initials get their first letter and the first later
 * one in which all of them differ: "Aria Fenn" and "Anna Falk" become "Ar" and "An".
 */
export function distinctInitials(labels: Iterable<string>): Map<string, string> {
    const groups = new Map<string, string[]>();
    for (const label of new Set(labels)) {
        const letters = initials(label);
        const key = letters.toLocaleLowerCase();
        groups.set(key, [...groups.get(key) ?? [], label]);
    }
    const taken = new Set([...groups].filter(([, group]) => group.length === 1).map(([key]) => key));
    const result = new Map<string, string>();
    for (const [key, group] of groups) {
        const spelled = group.map((label) => [...label.replaceAll(/\s+/g, "")]);
        const longest = Math.max(...spelled.map(({length}) => length));
        let chosen = group.map(initials);
        for (let index = 1; group.length > 1 && index < longest; index++) {
            const candidates = spelled.map((letters) => `${letters[0]}${letters[index] ?? ""}`);
            const keys = new Set(candidates.map((candidate) => candidate.toLocaleLowerCase()));
            if (keys.size < group.length || [...keys].some((candidate) => candidate !== key && taken.has(candidate))) continue;
            chosen = candidates;
            for (const candidate of keys) taken.add(candidate);
            break;
        }
        group.forEach((label, index) => result.set(label, chosen[index]!));
    }
    return result;
}
