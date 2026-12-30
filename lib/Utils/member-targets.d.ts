/**
 * Helper murni untuk memilih peserta grup yang menerima broadcast (sendMessageMembers).
 */
export type GroupMemberTarget = {
    id?: string | null;
    lid?: string | null;
    admin?: string | null;
};
export type SelectGroupMemberJidsOptions = {
    /** true (default): hanya anggota non-admin; false: semua peserta */
    onlyMember?: boolean;
    /** pembanding user untuk mengeluarkan pengirim (default: user tanpa device/server) */
    isSameUser?: (a: string, b: string) => boolean;
};
/**
 * Pilih JID penerima untuk broadcast grup.
 * - onlyMember=true  -> hanya anggota non-admin
 * - onlyMember=false -> semua peserta
 * Pengirim (meId) selalu dikeluarkan.
 */
export declare const selectGroupMemberJids: (participants: GroupMemberTarget[] | undefined, meId: string | undefined, options?: SelectGroupMemberJidsOptions) => string[];
