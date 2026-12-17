#!/usr/bin/env bash
# Executa, por linha de comando, os passos 1 a 17 do "Fluxo do avaliador" do desafio contra o produto local.
# Uso (na raiz de um clone): ./scripts/fluxo-avaliador.sh [--no-up] [--skip-gates]
# Imprime PASS/FAIL por verificação e termina com código != 0 se alguma falhar.
set -uo pipefail
cd "$(dirname "$0")/.."
WEB=${WEB:-http://localhost:3300}; API=${API:-$WEB}; KEY=${KEY:-catraca-parceiro-2026}
TMP=$(mktemp -d); FAILS=0; CHECKS=0
NO_UP=0; SKIP_GATES=0
for a in "$@"; do [ "$a" = "--no-up" ] && NO_UP=1; [ "$a" = "--skip-gates" ] && SKIP_GATES=1; done
ts() { TZ=America/Sao_Paulo date '+%H:%M:%S'; }
ok() { CHECKS=$((CHECKS+1)); echo "[$(ts)] PASS $1"; }
ko() { CHECKS=$((CHECKS+1)); FAILS=$((FAILS+1)); echo "[$(ts)] FAIL $1"; }
check() { if eval "$2"; then ok "$1"; else ko "$1"; fi; }
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const o=JSON.parse(s);const v=(new Function("o","return "+process.argv[1]))(o);console.log(typeof v==="object"?JSON.stringify(v):v)}catch(e){console.log("")}})' "$1"; }
day() { node -e 'const d=new Date(Date.now()+Number(process.argv[1])*864e5-3*36e5);console.log(d.toISOString().slice(0,10)+"T21:00")' "$1"; }
login() { curl -s -c "$TMP/$1" -b "$TMP/$1" -o /dev/null -w '%{http_code}' -X POST "$WEB/login" --data-urlencode "email=$2" --data-urlencode password=catraca123; }
get() { curl -s -b "$TMP/$1" "$WEB$2"; }
post() { local jar=$1 path=$2; shift 2; curl -s -b "$TMP/$jar" -c "$TMP/$jar" -o "$TMP/body" -D "$TMP/hdr" -w '%{http_code}' -X POST "$WEB$path" "$@"; }
loc() { grep -i '^location:' "$TMP/hdr" | tr -d '\r' | awk '{print $2}'; }
create_event() { # jar name capacity price -> id
  post "$1" /org/events --data-urlencode "name=$2" --data-urlencode "startsAt=$(day 31)" --data-urlencode venue=Bar --data-urlencode "capacity=$3" --data-urlencode "price=$4" >/dev/null
  loc | sed -E 's#.*/org/events/([^?]+).*#\1#'; }
publish() { post "$1" "/org/events/$2/publish" >/dev/null; }
apibuy() { curl -s -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d "{\"buyerEmail\":\"$2\",\"cardNumber\":\"$3\"}"; }
apibuy_code() { curl -s -o /dev/null -w '%{http_code}' -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d "{\"buyerEmail\":\"$2\",\"cardNumber\":\"$3\"}"; }
ticket() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$1"; }
tstatus() { ticket "$1" | json o.status; }
events() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"; }
seats() { events | json "(o.find(e=>e.id==='$1')||{}).availableSeats"; }
inlist() { events | json "o.some(e=>e.id==='$1')"; }
painel() { get a "/org/events/$1" | tr -d '\n' | sed -E 's/.*id="painel">//; s#</table>.*##; s#<tr><th>##g; s#</th><td>#=#g; s#</td></tr>#;#g'; }
checkin() { post a "/org/events/$1/checkin" --data-urlencode "code=$2" >/dev/null; grep -o 'id="checkin-result"><strong>[^<]*' "$TMP/body" | sed 's/.*<strong>//'; }
wait_status() { local t=$1 want=$2 secs=$3 i=0; while [ $i -lt $((secs*4)) ]; do [ "$(tstatus "$t")" = "$want" ] && return 0; sleep 0.25; i=$((i+1)); done; return 1; }
RUN=$(date +%s)

echo "== 1. subida"
if [ $NO_UP = 0 ]; then ./scripts/up.sh >/dev/null 2>&1; check "1 up.sh termina com 0" "[ $? -eq 0 ]"; fi
check "1 produto acessível em $WEB" "[ \"$(curl -s -o /dev/null -w '%{http_code}' $WEB/)\" = 200 ]"
check "1 seed: login de A, B e participante" "[ \"$(login a org.a@catraca.test)$(login b org.b@catraca.test)$(login p participante@catraca.test)\" = 303303303 ]"

echo "== 2. E1 em rascunho"
E1N="E1 Jazz $RUN"; E1=$(create_event a "$E1N" 2 100,00)
check "2 E1 criado ($E1)" "[ -n \"$E1\" ]"
check "2 vitrine deslogada não mostra E1" "! curl -s $WEB/ | grep -q \"$E1N\""
check "2 listagem da API não mostra E1" "[ \"$(inlist $E1)\" = false ]"

echo "== 3. data de ontem"
c=$(post a /org/events --data-urlencode "name=Ontem $RUN" --data-urlencode "startsAt=$(day -1)" --data-urlencode venue=Bar --data-urlencode capacity=2 --data-urlencode price=10,00)
check "3 criação com data de ontem rejeitada (HTTP $c)" "[ $c = 422 ] && grep -q 'precisa estar no futuro' $TMP/body"

echo "== 4. publicar E1"
publish a "$E1"
check "4 E1 na vitrine" "curl -s $WEB/ | grep -q \"$E1N\""
SP=$(events | json "(e=>e&&e.availableSeats+'/'+e.priceCents)(o.find(e=>e.id==='$E1'))")
check "4 E1 na API com availableSeats 2 e priceCents 10000 ($SP)" "[ \"$SP\" = 2/10000 ]"

echo "== 5. participante novo compra na vitrine (0001)"
c=$(curl -s -c $TMP/n -b $TMP/n -o /dev/null -w '%{http_code}' -X POST $WEB/signup --data-urlencode "name=Novo $RUN" --data-urlencode "email=novo$RUN@example.com" --data-urlencode password=segredo1)
check "5 conta criada pela interface (HTTP $c)" "[ $c = 303 ]"
c=$(post n "/events/$E1/buy" --data-urlencode cardNumber=4000000000000001)
check "5 compra na vitrine (HTTP $c)" "[ $c = 303 ]"
check "5 Meus ingressos mostra pendente" "get n /my-tickets | grep -q pendente"
C1=$(get n /my-tickets | grep -o 'class="code">[A-Z0-9]*' | head -1 | sed 's/.*>//')
i=0; while [ $i -lt 20 ] && ! get n /my-tickets | grep -q confirmado; do sleep 0.25; i=$((i+1)); done
check "5 confirmado em até 5 s (C1=$C1)" "get n /my-tickets | grep -q confirmado"

echo "== 6. compra pela API com 0004"
R=$(apibuy $E1 t2@example.com 4000000000000004); T6AT=$(date +%s)
T2=$(echo "$R" | json o.ticketId); C2=$(echo "$R" | json o.code)
check "6 202 pending ($R)" "[ \"$(echo "$R" | json o.status)\" = pending ]"
check "6 E1 com availableSeats 0" "[ \"$(seats $E1)\" = 0 ]"

echo "== 7. antes de 30 s"
R=$(curl -s -w ' %{http_code}' -X POST "$API/api/partner/events/$E1/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"t7@example.com","cardNumber":"4000000000000001"}')
check "7 compra 409 sold_out ($R)" "[ \"$R\" = '{\"error\":\"sold_out\"} 409' ]"
check "7 vitrine exibe Ingressos esgotados ao participante" "get n /events/$E1 | grep -q 'Ingressos esgotados'"
check "7 ainda antes de 30 s do passo 6" "[ $(( $(date +%s) - T6AT )) -lt 30 ]"

echo "== 8. passados 45 s do passo 6"
sleep $(( 46 - ($(date +%s) - T6AT) ))
check "8 T2 declined" "[ \"$(tstatus $T2)\" = declined ]"
check "8 E1 com availableSeats 1" "[ \"$(seats $E1)\" = 1 ]"

echo "== 9. T3 com 0001"
T3=$(apibuy $E1 t3@example.com 4000000000000001 | json o.ticketId)
check "9 T3 confirmed em até 5 s" "wait_status $T3 confirmed 5"

echo "== 10. lotação e preço"
c=$(post a "/org/events/$E1/edit" --data-urlencode "name=$E1N" --data-urlencode "startsAt=$(day 31)" --data-urlencode venue=Bar --data-urlencode capacity=1 --data-urlencode price=100,00)
check "10 reduzir lotação para 1 rejeitado (HTTP $c)" "[ $c = 422 ]"
c=$(post a "/org/events/$E1/edit" --data-urlencode "name=$E1N" --data-urlencode "startsAt=$(day 31)" --data-urlencode venue=Bar --data-urlencode capacity=3 --data-urlencode price=150,00)
check "10 preço 150 e lotação 3 aceitos (HTTP $c)" "[ $c = 303 ]"
T4=$(apibuy $E1 t4@example.com 4000000000000001 | json o.ticketId)
check "10 T4 confirmed" "wait_status $T4 confirmed 6"
P=$(painel $E1)
check "10 painel E1 ($P)" "[ \"$P\" = 'Confirmados=3;Pendentes=0;Check-ins=0;Vagas disponíveis=0;Receita=R\$ 350,00;Estornados=0;' ]"

echo "== 11. check-in e acesso"
check "11 C1 -> Entrada liberada" "[ \"$(checkin $E1 $C1)\" = 'Entrada liberada' ]"
check "11 C1 de novo -> Ingresso já utilizado" "[ \"$(checkin $E1 $C1)\" = 'Ingresso já utilizado' ]"
check "11 C2 -> Ingresso não confirmado" "[ \"$(checkin $E1 $C2)\" = 'Ingresso não confirmado' ]"
check "11 ZZZZZZZZ -> Ingresso inválido para este evento" "[ \"$(checkin $E1 ZZZZZZZZ)\" = 'Ingresso inválido para este evento' ]"
check "11 painel com Check-ins 1" "painel $E1 | grep -q 'Check-ins=1;'"
URL="/org/events/$E1"
check "11 B: lista da área não mostra E1" "! get b /org | grep -q \"$E1N\""
get b "$URL" > $TMP/burl
check "11 B: endereço de E1 sem dados (nome, números, ingressos)" "! grep -qE \"$E1N|$C1|Confirmados|R\\$ 350\" $TMP/burl"
E2=$(create_event b "E2 $RUN" 1 20,00); publish b "$E2"
E2API=$(events | json "(o.find(e=>e.name==='E2 $RUN')||{}).id")
R=$(apibuy $E2API c3@example.com 4000000000000001); C3=$(echo "$R" | json o.code)
check "11 E2 do B pela API ($E2API, C3=$C3)" "[ -n \"$C3\" ] && [ \"$E2API\" = \"$E2\" ]"
check "11 participante da seed: endereço sem dados de E1" "! get p \"$URL\" | grep -qE \"$E1N|Confirmados\""
check "11 deslogado: endereço sem dados de E1" "! curl -sL $WEB$URL | grep -qE \"$E1N|Confirmados\""
check "11 A: C3 no check-in de E1 -> inválido" "[ \"$(checkin $E1 $C3)\" = 'Ingresso inválido para este evento' ]"

echo "== 12. E3 e cancelamento"
E3=$(create_event a "E3 $RUN" 5 50,00); publish a "$E3"
R5=$(apibuy $E3 t5@example.com 4000000000000003); T5AT=$(date +%s); T5=$(echo "$R5" | json o.ticketId)
R6=$(apibuy $E3 t6@example.com 4000000000000001); T6=$(echo "$R6" | json o.ticketId); C6=$(echo "$R6" | json o.code)
check "12 T6 confirmed" "wait_status $T6 confirmed 6"
c=$(post a "/org/events/$E3/cancel")
check "12 cancelamento antes de 30 s de T5 (HTTP $c, $(( $(date +%s) - T5AT )) s)" "[ $c = 303 ] && [ $(( $(date +%s) - T5AT )) -lt 30 ]"

echo "== 13. depois do cancelamento"
check "13 E3 fora da vitrine" "! curl -s $WEB/ | grep -q 'E3 $RUN'"
check "13 E3 fora da API" "[ \"$(inlist $E3)\" = false ]"
R=$(curl -s -w ' %{http_code}' -X POST "$API/api/partner/events/$E3/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"x@example.com","cardNumber":"4000000000000001"}')
check "13 compra 404 event_not_available ($R)" "[ \"$R\" = '{\"error\":\"event_not_available\"} 404' ]"
check "13 T6 refunded em até 10 s" "wait_status $T6 refunded 10"
check "13 T5 cancelled em até 10 s" "wait_status $T5 cancelled 10"
check "13 gestão de E3 não permite editar" "! get a /org/events/$E3 | grep -q 'action=\"/org/events/$E3/edit\"'"

echo "== 14. passados 45 s de T5"
sleep $(( 46 - ($(date +%s) - T5AT) ))
check "14 T5 continua cancelled" "[ \"$(tstatus $T5)\" = cancelled ]"
check "14 C6 -> Evento cancelado" "[ \"$(checkin $E3 $C6)\" = 'Evento cancelado' ]"
P=$(painel $E3)
check "14 painel E3 ($P)" "[ \"$P\" = 'Confirmados=0;Pendentes=0;Check-ins=0;Vagas disponíveis=0;Receita=R\$ 0,00;Estornados=1;' ]"

echo "== 15. rajadas"
for n in 4 5; do
  E=$(create_event a "E$n $RUN" 5 10,00); publish a "$E"
  OUT=$(seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$E/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c | tr -s ' ' | tr '\n' ',')
  check "15 E$n: 5x202 e 25x409 ($OUT)" "[ \"$OUT\" = ' 5 202, 25 409,' ]"
  i=0; while [ $i -lt 40 ] && ! painel $E | grep -q 'Confirmados=5;'; do sleep 0.25; i=$((i+1)); done
  check "15 E$n: painel Confirmados 5 e Vagas 0 em até 10 s ($(painel $E))" "painel $E | grep -q 'Confirmados=5;' && painel $E | grep -q 'Vagas disponíveis=0;'"
done

echo "== 16. erros da API"
for m in "GET $API/api/partner/events" "POST $API/api/partner/events/x/purchases" "GET $API/api/partner/tickets/x"; do
  set -- $m
  a1=$(curl -s -w ' %{http_code}' -X $1 $2 -H 'Content-Type: application/json' -d '{}')
  a2=$(curl -s -w ' %{http_code}' -X $1 $2 -H 'X-Api-Key: errada' -H 'Content-Type: application/json' -d '{}')
  check "16 $1 $2 sem chave e com chave errada -> 401" "[ \"$a1|$a2\" = '{\"error\":\"unauthorized\"} 401|{\"error\":\"unauthorized\"} 401' ]"
done
R=$(curl -s -w ' %{http_code}' -X POST "$API/api/partner/events/$E1/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"x@example.com","cardNumber":"123"}')
check "16 cardNumber 123 -> 422 invalid_request ($R)" "[ \"$R\" = '{\"error\":\"invalid_request\"} 422' ]"
R=$(curl -s -w ' %{http_code}' -H "X-Api-Key: $KEY" "$API/api/partner/tickets/tkt_naoexiste")
check "16 ticket inexistente -> 404 ticket_not_found ($R)" "[ \"$R\" = '{\"error\":\"ticket_not_found\"} 404' ]"

echo "== 17. gates, derrubar e subir de novo"
if [ $SKIP_GATES = 0 ]; then ./scripts/gates.sh > $TMP/gates.log 2>&1; g=$?; check "17 gates passam ($(grep -E '^# (tests|fail)' $TMP/gates.log | tr '\n' ' '))" "[ $g -eq 0 ]"; fi
./scripts/down.sh >/dev/null 2>&1
check "17 depois de derrubar, a porta não responde" "! curl -s -m 3 -o /dev/null $WEB/health"
check "17 nenhum container do projeto rodando" "[ -z \"$(docker ps -q --filter label=com.docker.compose.project=catraca)\" ]"
./scripts/up.sh >/dev/null 2>&1; u=$?
check "17 sobe de novo sem erro" "[ $u -eq 0 ]"
check "17 credenciais da seed continuam funcionando" "[ \"$(login a org.a@catraca.test)$(login b org.b@catraca.test)$(login p participante@catraca.test)\" = 303303303 ]"

echo "== resultado: $((CHECKS-FAILS))/$CHECKS verificações passaram"
rm -rf "$TMP"
[ $FAILS -eq 0 ]
