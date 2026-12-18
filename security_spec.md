# ETC RECARGA — Especificação de Segurança (Payload-First TDD)

## 1. Invariantes de Dados

1. **Identidade e Isolamento de PII (`/users/{userId}`)**: Um utilizador autenticado só pode ler e editar o seu próprio perfil. O campo `role` nasce sempre como `"customer"` na criação e é imutável pelo cliente.
2. **Acesso Administrativo Real (`/admins/{userId}` e email verificado)**: Apenas o email administrativo verificado (`belmiro.sousa.07@gmail.com` com `email_verified == true`) ou um documento em `/admins/{uid}` pode gerir produtos, métodos de pagamento, taxas, câmbio, logs e confirmar/entregar encomendas.
3. **Catálogo Seguro (`/products/{productId}`, `/paymentMethods/{methodId}`, `/settings/{settingId}`)**: Leitura pública para visitantes; escrita exclusivamente administrativa.
4. **Propriedade e Integridade das Encomendas (`/orders/{orderId}`)**:
   - Na criação, `userId == request.auth.uid`, `status == "Aguardando pagamento"`, `createdAt == request.time`, `updatedAt == request.time`.
   - O cliente nunca pode alterar preços (`subtotalKz`, `feeKz`, `totalKz`), nem confirmar pagamento (`"Pagamento confirmado"`), nem marcar `"Entregue"`.
   - O cliente só pode transitar de `"Aguardando pagamento"` para `"Comprovativo recebido"` (anexando comprovativo) ou `"Cancelado"`.
   - Consultas `list` exigem `resource.data.userId == request.auth.uid` (ou `isAdmin()`).
5. **Subcoleções Protegidas (Master Gate)**: `items`, `history`, e `receipts` verificam sempre a propriedade da encomenda pai `/orders/{orderId}` com `get()`.
6. **Logs Imutáveis (`/adminLogs/{logId}` e `/orders/{orderId}/history/{entryId}`)**: Não admitem `update` nem `delete`.
7. **Sem Dados de Cartão**: Nenhum esquema ou formulário recolhe número completo de cartão, CVV, PIN ou OTP.

## 2. "Dirty Dozen" — 12 Payloads de Ataque Bloqueados

1. **Escalada de Privilégio no Perfil**: `{ "uid": "u1", "role": "admin" }` em `/users/u1` -> `PERMISSION_DENIED`.
2. **Criação de Encomenda em Nome de Terceiro**: `{ "userId": "vitima", "status": "Aguardando pagamento" }` -> `PERMISSION_DENIED`.
3. **Auto-Confirmação de Pagamento pelo Cliente**: `update /orders/o1` com `{ "status": "Pagamento confirmado" }` -> `PERMISSION_DENIED`.
4. **Auto-Entrega pelo Cliente**: `update /orders/o1` com `{ "status": "Entregue" }` -> `PERMISSION_DENIED`.
5. **Adulteração de Total da Encomenda**: `update /orders/o1` com `{ "totalKz": 1 }` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: `create /orders/o1` com campo extra `"isPaid": true` -> `PERMISSION_DENIED`.
7. **Spoofing de Email Administrativo não verificado**: Token `{ "email": "belmiro.sousa.07@gmail.com", "email_verified": false }` -> `PERMISSION_DENIED`.
8. **Listagem Global de Encomendas por Cliente**: `list /orders` sem filtro `where("userId", "==", uid)` -> `PERMISSION_DENIED`.
9. **Leitura de Perfil Alheio (PII Leak)**: `get /users/outroUid` -> `PERMISSION_DENIED`.
10. **Envenenamento de ID**: `create /orders/{idCom200Chars}` -> `PERMISSION_DENIED`.
11. **Upload de Formato Proibido nos Comprovativos**: `create /orders/o1/receipts/r1` com `mimeType: "application/x-msdownload"` -> `PERMISSION_DENIED`.
12. **Apagamento/Edição de Auditoria**: `delete /adminLogs/l1` ou `update /orders/o1/history/h1` -> `PERMISSION_DENIED`.
