import React, { useState, useEffect } from "react";
import { Button, Loading, ErrorBox } from "../ui";
import { api, money } from "../api";
import {
  Search,
  Plus,
  PackagePlus,
  MoreVertical,
  Layers,
  History,
  Eye,
  Edit2,
  FileSpreadsheet,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  X,
  PackageCheck,
  Download,
} from "lucide-react";
import { AddInventoryModal } from "./AddInventoryModal";
import { BulkInventoryModal } from "./BulkInventoryModal";
import { ProductDetailsModal } from "./ProductDetailsModal";
import { BatchListModal } from "./BatchListModal";
import { StockMovementModal } from "./StockMovementModal";
import { AddStockModal } from "./AddStockModal";
import { ClinicalSelect } from "../ClinicalSelect";

export interface InventoryListTabProps {
  categories: Array<{ id: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  onOpenCategoryModal: () => void;
  onOpenSupplierModal: () => void;
}

export function InventoryListTab({
  categories,
  suppliers,
  onOpenCategoryModal,
  onOpenSupplierModal,
}: InventoryListTabProps) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  // Filters (Default: Category = "all", Status = "active", Product search = "")
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [searchTerm, setSearchTerm] = useState("");

  // Selection Checkbox State
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [viewDetailsItem, setViewDetailsItem] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<any | null>(null);
  const [addStockItem, setAddStockItem] = useState<any | null>(null);
  const [viewBatchesItem, setViewBatchesItem] = useState<any | null>(null);
  const [viewMovementsItem, setViewMovementsItem] = useState<any | null>(null);

  // Active menu dropdown ID
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  const fetchInventory = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (categoryFilter && categoryFilter !== "all") params.append("category", categoryFilter);
      if (statusFilter && statusFilter !== "all") params.append("status", statusFilter);
      if (searchTerm.trim()) params.append("q", searchTerm.trim());

      const url = `/inventory?${params.toString()}`;
      const data = await api<any[]>(url);
      setItems(data || []);
      setSelectedIds([]);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, [categoryFilter, statusFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchInventory();
  };

  // Selection handlers
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(items.map((i) => i.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id]);
    } else {
      setSelectedIds((prev) => prev.filter((i) => i !== id));
    }
  };

  const handleToggleActive = async (item: any) => {
    try {
      if (item.is_active) {
        await api(`/inventory/${item.id}`, "DELETE");
      } else {
        await api(`/inventory/${item.id}`, "PATCH", { is_active: true });
      }
      setActiveMenuId(null);
      fetchInventory();
    } catch (err) {
      console.error("Toggle item active error:", err);
    }
  };

  // Close menus on outside click
  useEffect(() => {
    const handleDocClick = () => setActiveMenuId(null);
    document.addEventListener("click", handleDocClick);
    return () => document.removeEventListener("click", handleDocClick);
  }, []);

  // Export current inventory items as CSV
  const handleExportCSV = () => {
    if (!items || items.length === 0) {
      alert("No inventory records to export.");
      return;
    }
    const headers = [
      "Product Name",
      "Trade Name",
      "Category",
      "Latest Retail Price",
      "Stock Quantity",
      "Reorder Level",
      "Quantity to be Ordered",
      "Status",
      "Product Code",
      "HSN Code",
    ];
    const rows = items.map((i) => [
      `"${(i.name || "").replace(/"/g, '""')}"`,
      `"${(i.trade_name || "").replace(/"/g, '""')}"`,
      `"${(i.category || "").replace(/"/g, '""')}"`,
      (i.retail_price || 0).toFixed(2),
      i.balance || 0,
      i.reorder_level || 0,
      i.order_quantity || (i.balance <= i.reorder_level && i.reorder_level > 0 ? (i.reorder_level * 2 - i.balance) : "--"),
      `"${i.status || ""}"`,
      `"${i.product_code || ""}"`,
      `"${i.hsn_code || ""}"`,
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `inventory_export_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Product Update action
  const handleProductUpdate = () => {
    if (selectedIds.length === 1) {
      const selected = items.find((i) => i.id === selectedIds[0]);
      if (selected) {
        setEditItem(selected);
        setShowAddModal(true);
        return;
      }
    }
    if (selectedIds.length > 1) {
      alert(`Product Update: ${selectedIds.length} items selected. Use individual row actions or select 1 item to edit.`);
      return;
    }
    alert("Please select a product from the table to update.");
  };

  return (
    <div>
      {/* 1. FILTER & ACTION TOOLBAR */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 12,
          background: "#ffffff",
          padding: "12px 16px",
          borderRadius: 6,
          border: "1px solid #e2e8f0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flex: "1 1 420px" }}>
          <div style={{ minWidth: 164 }}>
            <ClinicalSelect
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "all", label: "All categories" },
                ...categories.map((c) => ({ value: c.name, label: c.name })),
              ]}
              aria-label="Filter by Category"
              className="w-full"
            />
          </div>

          <div style={{ minWidth: 140 }}>
            <ClinicalSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
                { value: "all", label: "All statuses" },
                { value: "in_stock", label: "In stock" },
                { value: "low_stock", label: "Low stock" },
                { value: "out_of_stock", label: "Out of stock" },
                { value: "expired", label: "Expired" },
              ]}
              aria-label="Filter by Status"
              className="w-full"
            />
          </div>

          <form
            onSubmit={handleSearchSubmit}
            style={{ position: "relative", flex: "1 1 220px", maxWidth: 300 }}
          >
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 10,
                top: "50%",
                transform: "translateY(-50%)",
                color: "#94a3b8",
                pointerEvents: "none",
              }}
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search product or ID (Enter)…"
              style={{
                width: "100%",
                height: 34,
                padding: "0 28px 0 30px",
                borderRadius: 4,
                border: "1px solid #cbd5e1",
                fontSize: 13,
                color: "#0f172a",
                boxSizing: "border-box",
              }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setTimeout(fetchInventory, 10);
                }}
                style={{
                  position: "absolute",
                  right: 6,
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "#94a3b8",
                  padding: 2,
                }}
                title="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </form>
        </div>

        {/* Right Action Buttons */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            style={{
              height: 34,
              padding: "0 12px",
              borderRadius: 4,
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              color: "#334155",
              fontSize: 12.5,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Bulk add
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            style={{
              height: 34,
              padding: "0 12px",
              borderRadius: 4,
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              color: "#334155",
              fontSize: 12.5,
              fontWeight: 500,
              cursor: "pointer",
            }}
            title="Export filtered inventory records to CSV"
          >
            Export CSV
          </button>

          <button
            type="button"
            onClick={handleProductUpdate}
            style={{
              height: 34,
              padding: "0 12px",
              borderRadius: 4,
              background: "#ffffff",
              border: "1px solid #cbd5e1",
              color: "#334155",
              fontSize: 12.5,
              fontWeight: 500,
              cursor: "pointer",
            }}
            title="Edit selected product"
          >
            Edit selected
          </button>

          <button
            type="button"
            onClick={() => {
              setEditItem(null);
              setShowAddModal(true);
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              height: 34,
              padding: "0 14px",
              borderRadius: 4,
              background: "#0B6E75",
              border: "none",
              color: "#ffffff",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
            aria-label="Add Inventory"
          >
            <Plus size={15} />
            <span>Add item</span>
          </button>
        </div>
      </div>

      <ErrorBox error={error} />

      {/* ================= 3. INVENTORY TABLE ================= */}
      {/* Exact 8 Headings:
          1. Checkbox
          2. Product Name
          3. Category
          4. Latest Retail Price
          5. Stock Quantity
          6. Reorder Level
          7. Quantity to be Ordered
          8. Actions
      */}
      {loading ? (
        <Loading />
      ) : items.length === 0 ? (
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: 8,
            padding: "48px 16px",
            textAlign: "center",
            color: "#64748b",
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
            No inventory records found
          </div>
          <div style={{ fontSize: 13 }}>
            Try adjusting your category or status filters, or use the <strong>+ Inventory</strong> action above to add items.
          </div>
        </div>
      ) : (
        <div
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: 6,
            overflowX: "auto",
          }}
        >
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 13,
              textAlign: "left",
            }}
          >
            <thead>
              <tr
                style={{
                  background: "#f8fafc",
                  borderBottom: "1px solid #e2e8f0",
                  color: "#64748b",
                  fontWeight: 500,
                }}
              >
                <th style={{ width: 40, padding: "8px 12px", textAlign: "center", textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>
                  <input
                    type="checkbox"
                    checked={items.length > 0 && items.every((i) => selectedIds.includes(i.id))}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    aria-label="Select all inventory items"
                  />
                </th>
                <th style={{ padding: "8px 12px", textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>Product</th>
                <th style={{ padding: "8px 12px", width: 140, textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>Category</th>
                <th style={{ padding: "8px 12px", width: 110, textAlign: "right", textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>Retail price</th>
                <th style={{ padding: "8px 12px", width: 120, textAlign: "right", textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>In stock</th>
                <th style={{ padding: "8px 12px", width: 100, textAlign: "right", textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>Reorder</th>
                <th style={{ padding: "8px 12px", width: 100, textAlign: "right", textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>To order</th>
                <th style={{ padding: "8px 12px", width: 64, textAlign: "center", textTransform: "none", letterSpacing: 0, fontSize: 12, fontWeight: 500 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const isMenuOpen = activeMenuId === item.id;
                const stockQty = item.balance || 0;
                const reorderLvl = item.reorder_level || 0;
                const qtyToBeOrdered =
                  item.order_quantity > 0
                    ? item.order_quantity
                    : stockQty <= reorderLvl && reorderLvl > 0
                      ? reorderLvl * 2 - stockQty
                      : "—";

                const cleanTrade = (item.trade_name || "").replace(/^["']+|["']+$/g, "").trim();
                const cleanCode = (item.product_code || "").replace(/^["']+|["']+$/g, "").trim();

                return (
                  <tr
                    key={item.id}
                    style={{
                      borderBottom: "1px solid #f1f5f9",
                      background: isSelected ? "#EFF8F7" : "#ffffff",
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.background = "#f8fafc";
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.background = "#ffffff";
                    }}
                  >
                    <td style={{ padding: "10px 12px", textAlign: "center" }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => handleSelectRow(item.id, e.target.checked)}
                        aria-label={`Select ${item.name}`}
                      />
                    </td>

                    <td style={{ padding: "10px 12px" }}>
                      <div style={{ fontWeight: 600, color: "#0f172a", fontSize: 13 }}>
                        {item.name}
                      </div>
                      {cleanTrade && cleanTrade.toLowerCase() !== (item.name || "").toLowerCase() && (
                        <div style={{ fontSize: 11.5, color: "#0B6E75", fontWeight: 500, marginTop: 2 }}>
                          {cleanTrade}
                        </div>
                      )}
                      {cleanCode && (
                        <div style={{ fontSize: 11, color: "#64748b", marginTop: 1, fontFamily: "monospace" }}>
                          {cleanCode}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: "10px 12px", color: "#334155" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "2px 7px",
                          borderRadius: 4,
                          fontSize: 11.5,
                          background: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          color: "#475569",
                          fontWeight: 500,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.category || "General"}
                      </span>
                    </td>

                    <td style={{ padding: "10px 12px", textAlign: "right", color: "#0f172a", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
                      ₹{(item.retail_price || 0).toFixed(2)}
                    </td>

                    <td style={{ padding: "10px 12px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: stockQty <= 0 ? "#dc2626" : reorderLvl > 0 && stockQty <= reorderLvl ? "#b45309" : "#0f172a",
                          }}
                        >
                          {stockQty}
                        </span>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "1px 6px",
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            background: stockQty <= 0 ? "#fef2f2" : reorderLvl > 0 && stockQty <= reorderLvl ? "#fffbeb" : "#ecfdf5",
                            color: stockQty <= 0 ? "#dc2626" : reorderLvl > 0 && stockQty <= reorderLvl ? "#b45309" : "#059669",
                            border: `1px solid ${stockQty <= 0 ? "#fecaca" : reorderLvl > 0 && stockQty <= reorderLvl ? "#fde68a" : "#a7f3d0"}`,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {stockQty <= 0 ? "Out" : reorderLvl > 0 && stockQty <= reorderLvl ? "Low" : "OK"}
                        </span>
                      </div>
                    </td>

                    <td style={{ padding: "10px 12px", textAlign: "right", color: "#475569", fontVariantNumeric: "tabular-nums" }}>
                      {reorderLvl}
                    </td>

                    <td
                      style={{
                        padding: "10px 12px",
                        textAlign: "right",
                        color: qtyToBeOrdered !== "—" ? "#0B6E75" : "#94a3b8",
                        fontWeight: qtyToBeOrdered !== "—" ? 600 : 400,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {qtyToBeOrdered}
                    </td>

                    {/* 8. Actions (Contextual Three-Dot Menu) */}
                    <td style={{ padding: "12px 14px", textAlign: "center", position: "relative" }}>
                      <div style={{ position: "relative", display: "inline-block" }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenuId(isMenuOpen ? null : item.id);
                          }}
                          style={{
                            background: "transparent",
                            border: "1px solid transparent",
                            borderRadius: 4,
                            padding: 4,
                            cursor: "pointer",
                            color: isMenuOpen ? "#0f766e" : "#64748b",
                          }}
                          title="Actions"
                          aria-label={`Actions for ${item.name}`}
                        >
                          <MoreVertical size={16} />
                        </button>

                        {/* Three-Dot Menu Dropdown */}
                        {isMenuOpen && (
                          <div
                            className="ehr-dropdown-fade"
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              position: "absolute",
                              right: 0,
                              top: "100%",
                              marginTop: 4,
                              width: 170,
                              background: "#ffffff",
                              border: "1px solid #cbd5e1",
                              borderRadius: 6,
                              boxShadow: "0 6px 16px rgba(0,0,0,0.12)",
                              zIndex: 100,
                              overflow: "hidden",
                              textAlign: "left",
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setViewDetailsItem(item.id);
                                setActiveMenuId(null);
                              }}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 12px",
                                fontSize: 12.5,
                                color: "#334155",
                                background: "transparent",
                                border: "none",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = "#f1f5f9")}
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                            >
                              <Eye size={14} />
                              <span>View Details</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setAddStockItem(item);
                                setActiveMenuId(null);
                              }}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 12px",
                                fontSize: 12.5,
                                color: "#334155",
                                background: "transparent",
                                border: "none",
                                borderTop: "1px solid #f1f5f9",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = "#f1f5f9")}
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                            >
                              <Plus size={14} />
                              <span>Add Stock Batch</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setViewBatchesItem(item);
                                setActiveMenuId(null);
                              }}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 12px",
                                fontSize: 12.5,
                                color: "#334155",
                                background: "transparent",
                                border: "none",
                                borderTop: "1px solid #f1f5f9",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = "#f1f5f9")}
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                            >
                              <Layers size={14} />
                              <span>View Batches</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setViewMovementsItem(item);
                                setActiveMenuId(null);
                              }}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 12px",
                                fontSize: 12.5,
                                color: "#334155",
                                background: "transparent",
                                border: "none",
                                borderTop: "1px solid #f1f5f9",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = "#f1f5f9")}
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                            >
                              <History size={14} />
                              <span>Stock Movement</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setEditItem(item);
                                setShowAddModal(true);
                                setActiveMenuId(null);
                              }}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 12px",
                                fontSize: 12.5,
                                color: "#334155",
                                background: "transparent",
                                border: "none",
                                borderTop: "1px solid #f1f5f9",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = "#f1f5f9")}
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                            >
                              <Edit2 size={14} />
                              <span>Edit Product</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleActive(item)}
                              style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                padding: "8px 12px",
                                fontSize: 12.5,
                                color: item.is_active ? "#b91c1c" : "#059669",
                                background: "transparent",
                                border: "none",
                                borderTop: "1px solid #f1f5f9",
                                cursor: "pointer",
                                textAlign: "left",
                              }}
                              onMouseEnter={(e) =>
                                (e.currentTarget.style.background = item.is_active ? "#fef2f2" : "#ecfdf5")
                              }
                              onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                            >
                              {item.is_active ? (
                                <>
                                  <XCircle size={14} />
                                  <span>Deactivate</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 size={14} />
                                  <span>Activate</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= MODALS ================= */}
      {showAddModal && (
        <AddInventoryModal
          editItem={editItem}
          categories={categories}
          suppliers={suppliers}
          onClose={() => {
            setShowAddModal(false);
            setEditItem(null);
          }}
          onSuccess={() => {
            setShowAddModal(false);
            setEditItem(null);
            fetchInventory();
          }}
          onOpenCategoryModal={onOpenCategoryModal}
          onOpenSupplierModal={onOpenSupplierModal}
        />
      )}

      {showBulkModal && (
        <BulkInventoryModal
          categories={categories}
          suppliers={suppliers}
          onClose={() => setShowBulkModal(false)}
          onSuccess={() => {
            setShowBulkModal(false);
            fetchInventory();
          }}
        />
      )}

      {viewDetailsItem && (
        <ProductDetailsModal
          itemId={viewDetailsItem}
          onClose={() => setViewDetailsItem(null)}
          onEditClick={() => {
            const itm = items.find((i) => i.id === viewDetailsItem);
            setViewDetailsItem(null);
            setEditItem(itm);
            setShowAddModal(true);
          }}
          onAddStockClick={() => {
            const itm = items.find((i) => i.id === viewDetailsItem);
            setViewDetailsItem(null);
            setAddStockItem(itm);
          }}
        />
      )}

      {addStockItem && (
        <AddStockModal
          item={addStockItem}
          suppliers={suppliers}
          onClose={() => setAddStockItem(null)}
          onSuccess={() => {
            setAddStockItem(null);
            fetchInventory();
          }}
        />
      )}

      {viewBatchesItem && (
        <BatchListModal
          item={viewBatchesItem}
          onClose={() => setViewBatchesItem(null)}
          onAddStockClick={() => {
            const itm = viewBatchesItem;
            setViewBatchesItem(null);
            setAddStockItem(itm);
          }}
        />
      )}

      {viewMovementsItem && (
        <StockMovementModal
          item={viewMovementsItem}
          onClose={() => setViewMovementsItem(null)}
        />
      )}
    </div>
  );
}
