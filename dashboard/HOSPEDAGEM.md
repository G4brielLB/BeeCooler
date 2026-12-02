# Hospedagem do painel na AWS: HTTPS com CloudFront

Situação em 02/12/2026. O painel é um site estático (`index.html` + `js/`) no bucket S3 `beecooler-dashboard` (`us-east-2`). As configurações citadas aqui estão em `dashboard/aws/`.

## Roteiro para quem administra a conta AWS

1. Pedir ao AWS Support a verificação da conta para o CloudFront (seção 3). Sem isso, o passo 2 é recusado.
2. Criar a distribuição (seção 4) e esperar o estado `Deployed`.
3. Aplicar a política de transição do bucket e testar o endereço `https://<id>.cloudfront.net` (seção 4.1).
4. Passar o endereço novo para a equipe e registrá-lo neste arquivo e no `README.md`.
5. Combinar com a equipe e fechar o bucket (seção 4.2).
6. A partir daí, invalidar o cache a cada publicação do painel (seção 5, item 1).

Todos os comandos são em PowerShell, com a AWS CLI autenticada na conta do projeto e executados na pasta `BeeCooler/dashboard`.

## 1. O problema

O bucket está com hospedagem de site estático ligada, e o endereço desse modo só existe em HTTP:

| Endereço | HTTP | HTTPS |
|---|---|---|
| `beecooler-dashboard.s3-website.us-east-2.amazonaws.com` (site estático) | ✅ 200 | 🔴 a conexão expira |
| `beecooler-dashboard.s3.us-east-2.amazonaws.com/index.html` (REST do S3) | — | ✅ 200, painel com dados reais |

Os navegadores atuais tentam HTTPS primeiro (modo "HTTPS-first"/"Sempre usar conexões seguras"). No endereço de site estático essa tentativa falha, e era preciso corrigir a URL na mão.

**Por que não Let's Encrypt.** O Let's Encrypt só emite certificado para um domínio que a equipe controla (não temos; `amazonaws.com` é da AWS) e precisa de um servidor onde instalar e renovar o certificado a cada 90 dias. O S3 não aceita certificado próprio e a arquitetura descarta EC2. Um certificado importado no ACM também não se renova sozinho.

**Solução adotada:** CloudFront na frente do bucket, como previsto em `docs/integracao_nuvem_aws_v1.2.md` (S3 privado + CloudFront com OAC, HTTPS obrigatório). O endereço `https://<id>.cloudfront.net` já vem com certificado da AWS, gratuito e renovado automaticamente. Se um dia houver domínio próprio, o certificado sai do ACM (gratuito, renovação automática), não do Let's Encrypt.

## 2. Enquanto o CloudFront não existe

Use o endereço HTTPS do REST do S3, que já funciona (testado em 02/12/2026: `index.html`, os quatro `js/` e a API carregam, sem erro no console):

**https://beecooler-dashboard.s3.us-east-2.amazonaws.com/index.html**

Os parâmetros continuam valendo (`?mock`, `?mock&alerta`, `#sistema`).

## 3. Estado na AWS

| Peça | Estado em 02/12/2026 |
|---|---|
| Origin Access Control `beecooler-dashboard-oac` | ✅ criado, ID `E8MFQJQKBJ9CT` (`aws/oac.json`) |
| Distribuição CloudFront | 🔴 não criada: a AWS recusou com *"Your account must be verified before you can add new CloudFront resources"* |
| Bucket | Público (política `LeituraPublicaDoSite`), bloqueio de acesso público desligado, site estático ligado |

**Desbloqueio:** quem administra a conta abre um caso no AWS Support (Console → Support → Create case → *Account and billing*, gratuito) pedindo a verificação da conta para o CloudFront e cola a mensagem de erro acima. Depois de liberado, siga a seção 4.

## 4. Criar a distribuição (depois da verificação da conta)

`aws/distribution.json` já está pronto: origem no REST do S3 com o OAC acima, `index.html` como objeto raiz, **HTTP redirecionado para HTTPS**, política de cache gerenciada *CachingOptimized*, compressão, HTTP/2 e 3, IPv6, todas as regiões de borda (inclui as do Brasil).

Em PowerShell, na pasta `BeeCooler/dashboard`:

```powershell
$conta = aws sts get-caller-identity --query Account --output text
$dist  = aws cloudfront create-distribution --distribution-config file://aws/distribution.json --query Distribution.Id --output text
aws cloudfront get-distribution --id $dist --query "Distribution.[Status,DomainName]"
```

- Se o OAC tiver sido apagado, recrie com `aws cloudfront create-origin-access-control --origin-access-control-config file://aws/oac.json` e troque o `OriginAccessControlId` em `aws/distribution.json`.
- Se a AWS responder `DistributionAlreadyExists`, troque o `CallerReference` do JSON (ele identifica cada criação).
- A distribuição leva alguns minutos para sair de `InProgress` para `Deployed`.
- Se o terminal for fechado entre uma etapa e outra, `$conta` e `$dist` se perdem. Para recuperá-los (o ID da distribuição também é o `<DISTRIBUICAO>` da seção 5):

  ```powershell
  $conta = aws sts get-caller-identity --query Account --output text
  $dist  = aws cloudfront list-distributions --query "DistributionList.Items[?Origins.Items[0].DomainName=='beecooler-dashboard.s3.us-east-2.amazonaws.com'].Id | [0]" --output text
  ```

### 4.1 Transição sem derrubar o endereço antigo

Primeiro, a política de transição: mantém a leitura pública (endereços antigos continuam funcionando) e libera o CloudFront.

```powershell
(Get-Content aws/bucket-policy-transicao.json -Raw).Replace('<CONTA>', $conta).Replace('<DISTRIBUICAO>', $dist) | Set-Content "$env:TEMP\bee-policy.json"
aws s3api put-bucket-policy --bucket beecooler-dashboard --policy "file://$env:TEMP/bee-policy.json"
```

Teste `https://<id>.cloudfront.net/`, `http://<id>.cloudfront.net/` (deve redirecionar para HTTPS) e `?mock&alerta`. Atualize os favoritos da equipe, este arquivo e `README.md` com o endereço novo.

### 4.2 Fechar o bucket (combinar com a equipe antes)

Quando todos estiverem usando o CloudFront: política só com o CloudFront, bloqueio de acesso público ligado e site estático desligado. A partir daí **os endereços `s3-website` e `s3.us-east-2.amazonaws.com` deixam de abrir o painel**.

```powershell
(Get-Content aws/bucket-policy.json -Raw).Replace('<CONTA>', $conta).Replace('<DISTRIBUICAO>', $dist) | Set-Content "$env:TEMP\bee-policy.json"
aws s3api put-bucket-policy --bucket beecooler-dashboard --policy "file://$env:TEMP/bee-policy.json"
aws s3api put-public-access-block --bucket beecooler-dashboard --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api delete-bucket-website --bucket beecooler-dashboard
```

## 5. Cuidados

1. **Cache depois de cada publicação.** O CloudFront guarda cópias nas bordas. Depois do `aws s3 cp`/`aws s3 sync` do `README.md`, invalide o cache para ninguém ficar com um `app.js` antigo:

   ```powershell
   aws cloudfront create-invalidation --distribution-id <DISTRIBUICAO> --paths "/*"
   ```

   `<DISTRIBUICAO>` é o ID da distribuição (começa com `E`), que aparece no console do CloudFront ou com o comando de recuperação da seção 4. Os arquivos já sobem com `Cache-Control: no-cache`, o que faz a borda revalidar rapidamente; a invalidação garante a troca imediata. `"/*"` conta como um caminho só na cota mensal gratuita de invalidações.
2. **CORS da API.** Hoje as Lambdas respondem `Access-Control-Allow-Origin: *` (lacuna 6 de `docs/nuvem_estado_2026-10-23.md`, pasta da equipe). Quando a origem for restringida, libere exatamente `https://<id>.cloudfront.net` (sem barra no fim) e, para desenvolvimento, `http://localhost:8000`. Sem isso o painel abre mas não carrega dados. Enquanto o bucket estiver aberto (seção 4.1), o endereço `https://beecooler-dashboard.s3.us-east-2.amazonaws.com` também precisa estar liberado.
3. **Custo.** A equipe conferiu em 02/12/2026 que o volume do painel cabe no plano gratuito do CloudFront. A distribuição criada pela CLI fica no modelo por uso; a troca para um plano de preço fixo, se desejada, é feita no console. Manter os AWS Budgets de US$ 1 e US$ 5 (`docs/integracao_nuvem_aws_v1.2.md`).
4. **Parâmetros na URL.** A política *CachingOptimized* não repassa a query string ao S3, o que não afeta o painel: `?mock` e `&alerta` são lidos pelo JavaScript no navegador. Se um dia o S3 precisar receber a query string, troque a política de cache.
5. **Endereço antigo.** Depois da seção 4.2, quem tiver o link `s3-website` nos favoritos verá erro. Avisar a equipe antes de fechar o bucket.
6. **Nada aqui é segredo.** Os JSON de `aws/` não têm credenciais; o ID da conta entra só na hora de aplicar, a partir do `aws sts`.
