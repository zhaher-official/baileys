import type { USyncQueryProtocol } from '../../Types/USync'
import { assertNodeErrorFree, type BinaryNode, getBinaryNodeChild } from '../../WABinary'
import type { USyncUser } from '../USyncUser'

export type USyncBusinessResult = {
	verifiedName: string | Uint8Array | null
	verifiedLevel: string | null
	profileTag: string | null
	pnJid: string | null
}

export class USyncBusinessProtocol implements USyncQueryProtocol {
	name = 'business'
	profileVersion: string

	constructor(profileVersion = '2') {
		this.profileVersion = profileVersion
	}

	getQueryElement(): BinaryNode {
		return {
			tag: 'business',
			attrs: {},
			content: [
				{ tag: 'verified_name', attrs: {} },
				{ tag: 'profile', attrs: { v: this.profileVersion } }
			]
		}
	}

	getUserElement(user: USyncUser): BinaryNode | null {
		const children: BinaryNode[] = []
		if (user.verifiedNameSerial) {
			children.push({ tag: 'verified_name', attrs: { serial: user.verifiedNameSerial } })
		}
		if (user.businessProfileTag) {
			children.push({ tag: 'profile', attrs: { tag: user.businessProfileTag } })
		}
		return children.length > 0 ? { tag: 'business', attrs: {}, content: children } : null
	}

	parser(node: BinaryNode): USyncBusinessResult | null {
		if (node.tag !== 'business') return null
		assertNodeErrorFree(node)
		const verifiedNameNode = getBinaryNodeChild(node, 'verified_name')
		const profileNode = getBinaryNodeChild(node, 'profile')
		return {
			verifiedName: (verifiedNameNode?.content as string | Uint8Array | undefined) ?? null,
			verifiedLevel: verifiedNameNode?.attrs?.verified_level ?? null,
			profileTag: profileNode?.attrs?.tag ?? null,
			pnJid: node.attrs?.pn_jid ?? null
		}
	}
}
