package com.petrol.takip

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.graphics.Color
import android.os.Bundle
import android.view.View
import androidx.activity.viewModels
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationCompat
import com.github.mikephil.charting.components.XAxis
import com.github.mikephil.charting.data.*
import com.github.mikephil.charting.formatter.IndexAxisValueFormatter
import com.petrol.takip.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val viewModel: PetrolViewModel by viewModels()
    private val KANAL_ID = "petrol_uyari"
    private var sonBildirimZaman = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        bildirimKanaliOlustur()
        sunucuAyarla()
        grafikAyarla()

        binding.btnGecmis.setOnClickListener { viewModel.gecmisYukle() }
        binding.btnUyarilar.setOnClickListener { viewModel.uyarilariYukle() }
        binding.btnAyarlar.setOnClickListener { sunucuDegistirDialog() }

        viewModel.uiDurumu.observe(this) { durum -> uiGuncelle(durum) }
        viewModel.gecmis.observe(this) { kayitlar -> grafikGuncelle(kayitlar) }
        viewModel.uyarilar.observe(this) { uyarilar -> uyariListesiGuncelle(uyarilar) }

        viewModel.otomatikGuncelle()
        viewModel.gecmisYukle()
    }

    private fun uiGuncelle(durum: UiDurumu) {
        when (durum) {
            is UiDurumu.Yukleniyor -> {
                binding.progressBar.visibility = View.VISIBLE
                binding.layoutVeriler.visibility = View.GONE
                binding.layoutHata.visibility = View.GONE
            }
            is UiDurumu.Basarili -> {
                binding.progressBar.visibility = View.GONE
                binding.layoutVeriler.visibility = View.VISIBLE
                binding.layoutHata.visibility = View.GONE

                val d = durum.durum
                binding.tvBrent.text = d.brent_usd?.let { "$%.2f".format(it) } ?: "--"
                binding.tvKur.text = d.usd_try?.let { "%.4f ₺".format(it) } ?: "--"
                binding.tvSonGuncelleme.text = "Son: ${d.son_guncelleme ?: "-"}"

                gosterDegisim(binding.tvBrentDegisim, d.brent_degisim)
                gosterDegisim(binding.tvKurDegisim, d.kur_degisim)

                if (d.uyari && d.uyari_mesaji.isNotBlank()) {
                    binding.cardUyari.visibility = View.VISIBLE
                    binding.tvUyariMesaj.text = d.uyari_mesaji
                    if (d.son_guncelleme != sonBildirimZaman) {
                        bildirimGonder(d.uyari_mesaji)
                        sonBildirimZaman = d.son_guncelleme ?: ""
                    }
                } else {
                    binding.cardUyari.visibility = View.GONE
                }

                d.hata?.let { binding.tvAltHata.text = it }
                binding.tvAltHata.visibility = if (d.hata != null) View.VISIBLE else View.GONE
            }
            is UiDurumu.Hata -> {
                binding.progressBar.visibility = View.GONE
                binding.layoutVeriler.visibility = View.GONE
                binding.layoutHata.visibility = View.VISIBLE
                binding.tvHataMesaj.text = durum.mesaj
            }
        }
    }

    private fun gosterDegisim(tv: android.widget.TextView, deger: Double) {
        val isaret = if (deger >= 0) "▲" else "▼"
        val renk = if (deger >= 0) Color.parseColor("#2ecc71") else Color.parseColor("#e74c3c")
        tv.text = "$isaret %${"%.2f".format(deger)}"
        tv.setTextColor(renk)
    }

    private fun grafikAyarla() {
        listOf(binding.chartBrent, binding.chartKur).forEach { chart ->
            chart.apply {
                description.isEnabled = false
                setTouchEnabled(true)
                isDragEnabled = true
                setScaleEnabled(true)
                setDrawGridBackground(false)
                xAxis.position = XAxis.XAxisPosition.BOTTOM
                xAxis.granularity = 1f
                xAxis.labelRotationAngle = -45f
                axisRight.isEnabled = false
                legend.isEnabled = false
                setNoDataText("Geçmiş yükleniyor...")
            }
        }
    }

    private fun grafikGuncelle(kayitlar: List<GecmisKayit>) {
        if (kayitlar.isEmpty()) return
        val etiketler = kayitlar.map { it.zaman.takeLast(8) }

        val brentGirdiler = kayitlar.mapIndexed { i, k -> Entry(i.toFloat(), k.brent_usd.toFloatOrNull() ?: 0f) }
        val brentDs = LineDataSet(brentGirdiler, "Brent (USD)").apply {
            color = Color.parseColor("#e67e22")
            setCircleColor(Color.parseColor("#e67e22"))
            lineWidth = 2f
            circleRadius = 3f
            setDrawValues(false)
        }
        binding.chartBrent.apply {
            data = LineData(brentDs)
            xAxis.valueFormatter = IndexAxisValueFormatter(etiketler)
            invalidate()
        }

        val kurGirdiler = kayitlar.mapIndexed { i, k -> Entry(i.toFloat(), k.usd_try.toFloatOrNull() ?: 0f) }
        val kurDs = LineDataSet(kurGirdiler, "USD/TRY").apply {
            color = Color.parseColor("#2980b9")
            setCircleColor(Color.parseColor("#2980b9"))
            lineWidth = 2f
            circleRadius = 3f
            setDrawValues(false)
        }
        binding.chartKur.apply {
            data = LineData(kurDs)
            xAxis.valueFormatter = IndexAxisValueFormatter(etiketler)
            invalidate()
        }
    }

    private fun uyariListesiGuncelle(uyarilar: List<Uyari>) {
        if (uyarilar.isEmpty()) {
            binding.tvUyariListesi.text = "Henüz uyarı yok."
            return
        }
        val sb = StringBuilder()
        uyarilar.forEach {
            sb.appendLine("• ${it.zaman.take(16)}")
            sb.appendLine("  ${it.mesaj}")
            sb.appendLine()
        }
        binding.tvUyariListesi.text = sb.toString().trimEnd()
    }

    private fun bildirimKanaliOlustur() {
        val kanal = NotificationChannel(KANAL_ID, "Petrol Uyarıları", NotificationManager.IMPORTANCE_HIGH)
            .apply { description = "Fiyat eşik uyarıları" }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(kanal)
    }

    private fun bildirimGonder(mesaj: String) {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val bildirim = NotificationCompat.Builder(this, KANAL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("⚠ Petrol/Döviz Uyarısı")
            .setContentText(mesaj)
            .setStyle(NotificationCompat.BigTextStyle().bigText(mesaj))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        nm.notify(System.currentTimeMillis().toInt(), bildirim)
    }

    private fun sunucuAyarla() {
        val prefs = getSharedPreferences("petrol", Context.MODE_PRIVATE)
        val url = prefs.getString("sunucu_url", null)
        if (url != null) {
            ApiIstemci.baslat(url)
        } else {
            sunucuDegistirDialog()
        }
    }

    private fun sunucuDegistirDialog() {
        val prefs = getSharedPreferences("petrol", Context.MODE_PRIVATE)
        val mevcutUrl = prefs.getString("sunucu_url", "http://192.168.1.100:5000/")

        val input = android.widget.EditText(this).apply {
            setText(mevcutUrl)
            hint = "http://192.168.1.x:5000/"
        }

        AlertDialog.Builder(this)
            .setTitle("Sunucu Adresi")
            .setMessage("Python API sunucusunun IP adresini girin:")
            .setView(input)
            .setPositiveButton("Kaydet") { _, _ ->
                val url = input.text.toString().trim().let { if (it.endsWith("/")) it else "$it/" }
                prefs.edit().putString("sunucu_url", url).apply()
                ApiIstemci.baslat(url)
                viewModel.otomatikGuncelle()
            }
            .setNegativeButton("İptal", null)
            .show()
    }
}
