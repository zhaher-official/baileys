import { type LabelAssociation, LabelAssociationType } from '../Types/LabelAssociation'

/** Map-backed entity store: lookup by id, list all, upsert and delete. */
export class ObjectRepository<T extends Record<string, any> = Record<string, any>> {
	private entityMap: Map<string, T>

	constructor(entities: Record<string, T> = {}) {
		this.entityMap = new Map(Object.entries(entities))
	}

	findById(id: string): T | undefined {
		return this.entityMap.get(id)
	}

	findAll(): T[] {
		return Array.from(this.entityMap.values())
	}

	upsertById(id: string, entity: T): this {
		this.entityMap.set(id, { ...entity } as T)
		return this
	}

	deleteById(id: string): boolean {
		return this.entityMap.delete(id)
	}

	count(): number {
		return this.entityMap.size
	}

	toJSON(): T[] {
		return this.findAll()
	}
}

export default ObjectRepository

/** Key function for messages: the message id. */
export const waMessageID = (m: { key?: { id?: string | null } | null }): string => m.key?.id || ''

/** Key function for label associations: chat + message (for message labels) + label. */
export const waLabelAssociationKey = {
	key: (la: LabelAssociation): string =>
		la.type === LabelAssociationType.Chat ? la.chatId + la.labelId : la.chatId + la.messageId + la.labelId,
	compare: (k1: string, k2: string): number => k2.localeCompare(k1)
}
