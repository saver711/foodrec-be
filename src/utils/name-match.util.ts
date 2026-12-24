export type NameMatcher = (names: string[]) => number | null

const MIN_FUZZY_LENGTH = 4
const LONG_QUERY_LENGTH = 6

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\p{M}'’‘`]/gu, "")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ")

const lowest = (ranks: (number | null)[]) => {
  const matches = ranks.filter(rank => rank !== null)
  return matches.length ? Math.min(...matches) : null
}

// The query may still be half typed, so it is compared with every beginning of the word and the closest one counts.
const countEditsToPrefix = (query: string, word: string) => {
  let previousRow = Array.from({ length: word.length + 1 }, (_, column) => column)
  for (let row = 1; row <= query.length; row++) {
    const currentRow = [row]
    for (let column = 1; column <= word.length; column++) {
      const substitution = previousRow[column - 1] + (query[row - 1] === word[column - 1] ? 0 : 1)
      currentRow.push(Math.min(substitution, previousRow[column] + 1, currentRow[column - 1] + 1))
    }
    previousRow = currentRow
  }
  return Math.min(...previousRow)
}

export const createPrefixMatcher = (text: string): NameMatcher => {
  const query = normalize(text)
  const rankName = (name: string) => {
    const normalizedName = normalize(name)
    if (normalizedName.startsWith(query)) return 0
    const laterWordStarts = normalizedName.split(" ").map((_, index, words) => words.slice(index).join(" "))
    return laterWordStarts.some(rest => rest.startsWith(query)) ? 1 : null
  }
  return names => (query ? lowest(names.map(rankName)) : null)
}

export const createFuzzyMatcher = (text: string): NameMatcher => {
  const query = normalize(text)
  const maxEdits = query.length >= LONG_QUERY_LENGTH ? 2 : 1
  const rankName = (name: string) => {
    const normalizedName = normalize(name)
    const edits = [normalizedName, ...normalizedName.split(" ")]
      .filter(candidate => candidate[0] === query[0])
      .map(candidate => countEditsToPrefix(query, candidate))
      .filter(count => count <= maxEdits)
    return lowest(edits)
  }
  return names => (query.length < MIN_FUZZY_LENGTH ? null : lowest(names.map(rankName)))
}
