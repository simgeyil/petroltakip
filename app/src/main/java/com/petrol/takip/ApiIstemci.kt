package com.petrol.takip

import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.GET
import retrofit2.http.Query

data class Durum(
    val brent_usd: Double?,
    val usd_try: Double?,
    val brent_degisim: Double,
    val kur_degisim: Double,
    val son_guncelleme: String?,
    val uyari: Boolean,
    val uyari_mesaji: String,
    val hata: String?
)

data class GecmisKayit(
    val zaman: String,
    val brent_usd: String,
    val usd_try: String,
    val brent_degisim: String,
    val kur_degisim: String,
    val uyari: String
)

data class GecmisCevap(
    val toplam: Int,
    val kayitlar: List<GecmisKayit>
)

data class Uyari(
    val zaman: String,
    val mesaj: String,
    val brent_usd: Double,
    val usd_try: Double,
    val brent_degisim: Double,
    val kur_degisim: Double
)

data class UyariCevap(
    val toplam: Int,
    val uyarilar: List<Uyari>
)

data class Saglik(val durum: String, val zaman: String)

interface PetrolApi {
    @GET("api/durum")
    suspend fun durum(): Durum

    @GET("api/gecmis")
    suspend fun gecmis(@Query("limit") limit: Int = 50): GecmisCevap

    @GET("api/uyarilar")
    suspend fun uyarilar(@Query("limit") limit: Int = 20): UyariCevap

    @GET("api/saglik")
    suspend fun saglik(): Saglik
}

object ApiIstemci {
    private var retrofit: Retrofit? = null
    private var _api: PetrolApi? = null

    val api: PetrolApi
        get() = _api ?: throw IllegalStateException(
            "ApiIstemci.baslat(sunucuUrl) çağrılmadı!"
        )

    fun baslat(sunucuUrl: String) {
        retrofit = Retrofit.Builder()
            .baseUrl(sunucuUrl)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
        _api = retrofit!!.create(PetrolApi::class.java)
    }
}
