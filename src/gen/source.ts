// Reads a tool file with the TypeScript compiler: its exported args types, their JSDoc (description and @example),
// and a copy of the source where plain field docs become @description tags, which ts-to-zod turns into .describe().

import type * as TS from 'typescript'

export type ArgsDecl = { readonly name: string; readonly line: number; readonly description?: string; readonly examplePrompt?: string }

export type SourceRead = { readonly decls: ArgsDecl[]; readonly errors: string[]; readonly text: string }

type Edit = { readonly at: number; readonly insert: string }

const isExported = (ts: typeof TS, node: TS.Node) =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)

const docText = (ts: typeof TS, comment: string | TS.NodeArray<TS.JSDocComment> | undefined) => ts.getTextOfJSDocComment(comment)?.trim() || undefined

function typeMeta(ts: typeof TS, node: TS.Node) {
  const docs = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc)
  const tag = (name: string) => docText(ts, ts.getJSDocTags(node).find(t => t.tagName.text === name)?.comment)
  return { description: tag('description') ?? docText(ts, docs.at(-1)?.comment), examplePrompt: tag('example') }
}

// A member with a doc comment but no @description gets one, so the model sees the field's doc.
function describeEdits(ts: typeof TS, members: readonly TS.Node[]): Edit[] {
  return members.flatMap(member => {
    const doc = ts.getJSDocCommentsAndTags(member).filter(ts.isJSDoc).at(-1)
    const text = docText(ts, doc?.comment)?.replace(/\s+/g, ' ').replace(/\*\//g, '* /')
    if (!doc || !text || doc.tags?.some(t => t.tagName.text === 'description')) return []
    return [{ at: doc.end - 2, insert: `\n * @description ${text}\n ` }]
  })
}

const membersOf = (ts: typeof TS, node: TS.InterfaceDeclaration | TS.TypeAliasDeclaration): readonly TS.Node[] =>
  ts.isInterfaceDeclaration(node) ? node.members : ts.isTypeLiteralNode(node.type) ? node.type.members : []

const applyEdits = (text: string, edits: Edit[]) =>
  [...edits].sort((a, b) => b.at - a.at).reduce((out, { at, insert }) => out.slice(0, at) + insert + out.slice(at), text)

export function readSource(ts: typeof TS, fileName: string, text: string, argsSuffix: string): SourceRead {
  const file = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true)
  const decls: ArgsDecl[] = []
  const errors: string[] = []
  const edits: Edit[] = []
  for (const node of file.statements) {
    if (!(ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node))) continue
    edits.push(...describeEdits(ts, membersOf(ts, node)))
    const name = node.name.text
    if (!name.endsWith(argsSuffix) || !isExported(ts, node)) continue
    const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
    if (node.typeParameters?.length) {
      errors.push(`${fileName}:${line} ${name}: generic args types are not supported`)
      continue
    }
    decls.push({ name, line, ...typeMeta(ts, node) })
  }
  return { decls, errors, text: applyEdits(text, edits) }
}
