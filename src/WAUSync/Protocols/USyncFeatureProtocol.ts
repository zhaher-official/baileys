import type { USyncQueryProtocol } from '../../Types/USync'
import { type BinaryNode, getBinaryNodeChild } from '../../WABinary'
import type { USyncUser } from '../USyncUser'

/** Device feature flags that can be queried, from WhatsApp Web's WAWebUsyncFeature module. */
export const USYNC_FEATURES: readonly string[] = [
	'document',
	'encrypt',
	'encrypt_blist',
	'encrypt_contact',
	'encrypt_group_gen2',
	'encrypt_image',
	'encrypt_location',
	'encrypt_url',
	'encrypt_v2',
	'voip',
	'multi_agent'
]

export type USyncFeatureError = {
	errorCode?: number
	errorText?: string
}

export class USyncFeatureProtocol implements USyncQueryProtocol {
	name = 'feature'
	features: string[]

	/** @param features feature names to query (defaults to all known) */
	constructor(features?: string[]) {
		this.features = features && features.length ? features : [...USYNC_FEATURES]
	}

	getQueryElement(): BinaryNode {
		return {
			tag: 'feature',
			attrs: {},
			content: this.features.map(feature => ({ tag: feature, attrs: {} }))
		}
	}

	getUserElement(): BinaryNode | null {
		return null
	}

	parser(node: BinaryNode): Record<string, string> | USyncFeatureError | null {
		if (node.tag !== 'feature') return null
		const errorNode = getBinaryNodeChild(node, 'error')
		if (errorNode) {
			return {
				errorCode: errorNode.attrs?.code ? +errorNode.attrs.code : undefined,
				errorText: errorNode.attrs?.text
			}
		}

		const features: Record<string, string> = {}
		const children = Array.isArray(node.content) ? node.content : []
		for (const child of children) {
			if (child?.attrs && child.attrs.value !== undefined) {
				features[child.tag] = child.attrs.value
			}
		}
		return features
	}
}
