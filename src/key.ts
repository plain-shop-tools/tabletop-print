/** SHA-256 of the Pro key. The check runs on this device; nothing is sent anywhere. */
export const KEY_HASH = '119746aa33dc4d8eb6cf2bb12c83ee23bf06b3658e7768b71ddb2f589d16ffae';
export async function isProKey(typed: string): Promise<boolean> {
	const clean = typed.trim().toUpperCase();
	if (!clean) return false;
	const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
	return Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2, '0')).join('') === KEY_HASH;
}
