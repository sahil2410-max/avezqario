# AVEZQARIO Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: No document outside explicitly defined paths is readable or writable.
2. **PII Isolation**: Customer profiles (`/users/{userId}`), saved addresses (`/users/{userId}/addresses/{addressId}`), and orders (`/orders/{orderId}`) are strictly readable only by the owning verified user (`request.auth.uid == userId`) or a verified Admin.
3. **Catalog & Category Integrity**: Products and categories are publicly readable for storefront browsing, while all mutations (`create`, `update`, `delete`) require verified Admin privileges (`isAdmin()`).
4. **Order Subcollection Gate**: Order line items (`/orders/{orderId}/items/{itemId}`) verify parent order ownership via `get()` on `/orders/{orderId}` rather than trusting client-supplied arrays.
5. **Terminal Order Locking**: Once an order reaches `delivered` or `cancelled`, non-admin users cannot alter it.
6. **Temporal & ID Integrity**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), all strings enforce explicit `.size()` bounds, and all `createdAt` / `updatedAt` timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Admin Claim on Profile Create**: `{ "uid": "u1", "name": "Mallory", "email": "m@x.com", "isAdmin": true, "role": "admin", "createdAt": "<time>", "updatedAt": "<time>" }` -> Rejected by `hasOnly(...)`.
2. **Identity Spoofing on Order Create**: Signed in as `u1`, sending `{ "userId": "u2", ... }` -> Rejected by `incoming().userId == request.auth.uid`.
3. **Unverified Email Admin Spoof**: Token with `email: "shiventerprise.business@gmail.com"`, `email_verified: false` -> Rejected by `request.auth.token.email_verified == true`.
4. **Cross-User PII Read**: User `u1` calls `get(/users/u2)` or `list(/orders)` without matching `userId` -> Rejected by `isVerifiedOwner` / `resource.data.userId == request.auth.uid`.
5. **1.5KB Junk ID Poisoning**: Creating `/products/aaaa...(1500 chars)` -> Rejected by `isValidId()` (`size() <= 128`).
6. **State Shortcutting on Order Create**: Customer creates `/orders/o1` with `orderStatus: "delivered"` -> Rejected by `incoming().orderStatus == 'placed'`.
7. **Post-Delivery Order Mutation**: Customer attempts to update `orderStatus: "cancelled"` when `existing().orderStatus == "delivered"` -> Rejected by terminal lock.
8. **Type Poisoning on Product Update**: Admin or attacker sends `regularPrice: "free"` (string instead of number) -> Rejected by `isValidProduct()`.
9. **Client Timestamp Forgery**: Customer creates `/orders/o1` with backdated `createdAt: Timestamp(2020-01-01)` -> Rejected by `incoming().createdAt == request.time`.
10. **Non-Admin Product Price Tampering**: Customer attempts `update(/products/p1, { salePrice: 1 })` -> Rejected by `isAdmin()`.
11. **Unbounded Array Injection**: Sending `images` list with > 8 entries or non-string first element -> Rejected by `data.images.size() <= 8 && data.images[0] is string`.
12. **Orphaned Order Item Injection**: User `u1` creates `/orders/orderBelongingToU2/items/item1` -> Rejected by parent `get(/orders/orderBelongingToU2).data.userId == request.auth.uid`.
