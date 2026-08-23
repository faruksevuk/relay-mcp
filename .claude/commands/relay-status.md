# /relay-status — hızlı durum raporu

Hiçbir iş yapma; yalnızca oku ve raporla.

1. `overview` aracını çağır (argümansız).
2. Proje başına tek satır: **proje — X yeni görev · Y taslak · Z onaylı · N sürüyor · M bitti**.
3. `get_relay_config` ile rol atamalarını göster (varsa).
4. Toplamda insan aksiyonu bekleyen şey varsa (taslak/red) en üste bir cümle olarak yaz.

Bu komut asla submit_plan/claim_task/report_result çağırmaz.
