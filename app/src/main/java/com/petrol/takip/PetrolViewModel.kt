package com.petrol.takip

import androidx.lifecycle.LiveData
import androidx.lifecycle.MutableLiveData
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

sealed class UiDurumu {
    object Yukleniyor : UiDurumu()
    data class Basarili(val durum: Durum) : UiDurumu()
    data class Hata(val mesaj: String) : UiDurumu()
}

class PetrolViewModel : ViewModel() {

    private val _uiDurumu = MutableLiveData<UiDurumu>(UiDurumu.Yukleniyor)
    val uiDurumu: LiveData<UiDurumu> = _uiDurumu

    private val _gecmis = MutableLiveData<List<GecmisKayit>>()
    val gecmis: LiveData<List<GecmisKayit>> = _gecmis

    private val _uyarilar = MutableLiveData<List<Uyari>>()
    val uyarilar: LiveData<List<Uyari>> = _uyarilar

    fun otomatikGuncelle(aralik: Long = 30_000L) {
        viewModelScope.launch {
            while (isActive) {
                guncelle()
                delay(aralik)
            }
        }
    }

    private suspend fun guncelle() {
        try {
            val d = ApiIstemci.api.durum()
            _uiDurumu.postValue(UiDurumu.Basarili(d))
        } catch (e: Exception) {
            _uiDurumu.postValue(UiDurumu.Hata("Sunucuya ulaşılamıyor: ${e.message}"))
        }
    }

    fun gecmisYukle() {
        viewModelScope.launch {
            try {
                val cevap = ApiIstemci.api.gecmis(limit = 50)
                _gecmis.postValue(cevap.kayitlar.reversed())
            } catch (_: Exception) {}
        }
    }

    fun uyarilariYukle() {
        viewModelScope.launch {
            try {
                val cevap = ApiIstemci.api.uyarilar(limit = 20)
                _uyarilar.postValue(cevap.uyarilar.reversed())
            } catch (_: Exception) {}
        }
    }
}
