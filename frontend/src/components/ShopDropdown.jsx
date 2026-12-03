import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

const avatarUrlOf = (shop) => shop?.avatar_url || shop?.logo_url || shop?.logo?.url || '';

const avatarTextOf = (shop) => String(shop?.name || shop?.code || 'TS')
  .trim()
  .split(/\s+/)
  .slice(0, 2)
  .map((part) => part.charAt(0))
  .join('')
  .toUpperCase() || 'TS';

const ShopAvatar = ({ shop }) => {
  const avatarUrl = avatarUrlOf(shop);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  const showImage = Boolean(avatarUrl) && !imageFailed;
  return (
    <span className={`shop-dropdown__avatar${showImage ? '' : ' shop-dropdown__avatar--fallback'}`} aria-hidden="true">
      {showImage
        ? <img src={avatarUrl} alt="" loading="lazy" onError={() => setImageFailed(true)} />
        : avatarTextOf(shop)}
    </span>
  );
};

const ShopCopy = ({ shop, unknownLabel }) => (
  <span className="shop-dropdown__copy">
    <strong>{shop.name}</strong>
    <small>{shop.isAll ? shop.region : `${shop.region || unknownLabel} · ${shop.code || shop.platform_shop_id}`}</small>
  </span>
);

const ShopDropdown = ({
  id,
  shops,
  value,
  onChange,
  disabled = false,
  placeholder = 'Select a Shop',
  unknownLabel = 'Unknown',
  allLabel = '',
  allDescription = '',
  marketGroups,
}) => {
  const [open, setOpen] = useState(false);
  const [activeMarket, setActiveMarket] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const submenuRef = useRef(null);
  const hoverOpenedMarket = useRef(false);
  const options = useMemo(() => (
    allLabel
      ? [{ id: 'all', name: allLabel, region: allDescription, code: '', isAll: true }, ...shops]
      : shops
  ), [allDescription, allLabel, shops]);
  const selectedShop = useMemo(
    () => options.find((shop) => String(shop.id) === String(value))
      || marketGroups?.find((group) => group.selection.id === value)?.selection || null,
    [marketGroups, options, value],
  );
  const activeGroup = marketGroups?.find((group) => group.code === activeMarket);

  const closeMenu = () => {
    hoverOpenedMarket.current = false;
    setOpen(false);
    setActiveMarket(null);
  };

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.key === 'Escape' && event.defaultPrevented) return;
      if (event.key === 'Escape' || (event.type === 'pointerdown' && !rootRef.current?.contains(event.target))) {
        if (event.key === 'Escape' && marketGroups && rootRef.current?.contains(document.activeElement)) {
          triggerRef.current?.focus();
        }
        closeMenu();
      }
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', close);
    };
  }, [marketGroups, open]);

  const focusOption = (direction) => {
    window.requestAnimationFrame(() => {
      const options = [...(menuRef.current?.querySelectorAll('[role="option"]') || [])];
      if (!options.length) return;
      const currentIndex = options.indexOf(document.activeElement);
      const selectedIndex = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');
      const baseIndex = currentIndex >= 0 ? currentIndex : Math.max(selectedIndex, 0);
      options[(baseIndex + direction + options.length) % options.length]?.focus();
    });
  };

  const handleKeyDown = (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!open) {
      setOpen(true);
      focusOption(0);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      window.requestAnimationFrame(() => {
        const options = [...(menuRef.current?.querySelectorAll('[role="option"]') || [])];
        options[event.key === 'Home' ? 0 : options.length - 1]?.focus();
      });
      return;
    }
    focusOption(event.key === 'ArrowDown' ? 1 : -1);
  };

  const selectShop = (shopId) => {
    onChange(String(shopId));
    closeMenu();
    if (marketGroups) triggerRef.current?.focus();
  };

  const focusMarketItem = (ref, last = false) => {
    window.requestAnimationFrame(() => {
      const items = ref.current?.querySelectorAll('[role="menuitemradio"]');
      items?.[last ? items.length - 1 : 0]?.focus();
    });
  };

  const openMarket = (code) => {
    hoverOpenedMarket.current = false;
    setActiveMarket(code);
    focusMarketItem(submenuRef);
  };

  const onMarketKeyDown = (event) => {
    const inSubmenu = submenuRef.current?.contains(event.target);
    if (inSubmenu && (event.key === 'ArrowLeft' || event.key === 'Escape')) {
      event.preventDefault();
      document.getElementById(`${id}-market-${activeMarket}`)?.focus();
      setActiveMarket(null);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [...((inSubmenu ? submenuRef : menuRef).current?.querySelectorAll('[role="menuitemradio"]') || [])];
    if (!items.length) return;
    const index = items.indexOf(document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    if (event.key === 'Home') items[0].focus();
    else if (event.key === 'End') items.at(-1).focus();
    else items[(index + step + items.length) % items.length].focus();
  };

  const renderShop = (shop, grouped = false) => {
    const selected = String(shop.id) === String(value);
    return (
      <button
        className={`shop-dropdown__option${selected && !grouped ? ' shop-dropdown__option--active' : ''}`}
        type="button"
        role={grouped ? 'menuitemradio' : 'option'}
        tabIndex={grouped ? -1 : undefined}
        aria-checked={grouped ? selected : undefined}
        aria-selected={grouped ? undefined : selected}
        key={shop.id}
        onPointerEnter={grouped && shop.id === 'all' ? (event) => {
          if (event.pointerType === 'mouse') setActiveMarket(null);
        } : undefined}
        onClick={() => selectShop(shop.id)}
      >
        {shop.isAll ? null : <ShopAvatar shop={shop} />}
        <ShopCopy shop={shop} unknownLabel={unknownLabel} />
      </button>
    );
  };

  return (
    <div className="shop-dropdown" ref={rootRef} onBlur={marketGroups ? (event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeMenu();
    } : undefined}>
      <button
        id={id}
        ref={triggerRef}
        className="shop-dropdown__trigger"
        type="button"
        aria-haspopup={marketGroups ? 'menu' : 'listbox'}
        aria-expanded={open}
        aria-controls={open && marketGroups ? `${id}-markets` : undefined}
        disabled={disabled}
        onClick={() => {
          if (open) closeMenu();
          else {
            setOpen(true);
            if (marketGroups) focusMarketItem(menuRef);
          }
        }}
        onKeyDown={marketGroups ? (event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          setOpen(true);
          focusMarketItem(menuRef, event.key === 'ArrowUp');
        } : handleKeyDown}
      >
        <span className="shop-dropdown__current">
          {selectedShop?.isAll ? null : <ShopAvatar shop={selectedShop} />}
          {selectedShop ? <ShopCopy shop={selectedShop} unknownLabel={unknownLabel} /> : (
            <span className="shop-dropdown__copy"><strong>{placeholder}</strong></span>
          )}
        </span>
        <span className={`sidebar__chevron${open ? ' sidebar__chevron--open' : ''}`} aria-hidden="true" />
      </button>

      {open && marketGroups ? (
        <div className="shop-dropdown__market-menu" onKeyDown={onMarketKeyDown} onPointerLeave={(event) => {
          if (event.pointerType !== 'mouse' || !hoverOpenedMarket.current) return;
          hoverOpenedMarket.current = false;
          setActiveMarket(null);
        }}>
          <div className="shop-dropdown__market-panel" id={`${id}-markets`} role="menu" aria-labelledby={id} ref={menuRef}>
            {allLabel ? renderShop(options[0], true) : null}
            {marketGroups.map((group) => {
              const expanded = activeMarket === group.code;
              const selected = value === group.selection.id;
              const groupId = `${id}-market-${group.code}`;
              return (
                <div
                  key={group.code}
                  className="shop-dropdown__market-option"
                  role="presentation"
                  onPointerEnter={(event) => {
                    if (event.pointerType !== 'mouse' || expanded) return;
                    hoverOpenedMarket.current = true;
                    setActiveMarket(group.code);
                  }}
                >
                  <button
                    id={groupId}
                    className="shop-dropdown__option"
                    type="button"
                    role="menuitemradio"
                    tabIndex={-1}
                    aria-checked={selected}
                    onClick={() => selectShop(group.selection.id)}
                    onKeyDown={(event) => {
                      if (event.key !== 'ArrowRight') return;
                      event.preventDefault();
                      openMarket(group.code);
                    }}
                  >
                    <ShopCopy shop={group.selection} unknownLabel={unknownLabel} />
                  </button>
                  <button
                    className="shop-dropdown__option shop-dropdown__market-arrow"
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    aria-label={group.showShopsLabel}
                    aria-haspopup="menu"
                    aria-expanded={expanded}
                    aria-controls={expanded ? `${id}-market-shops` : undefined}
                    onClick={() => openMarket(group.code)}
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          {activeGroup ? (
            <div className="shop-dropdown__market-panel shop-dropdown__market-shops" id={`${id}-market-shops`} role="menu" aria-labelledby={`${id}-market-${activeGroup.code}`} ref={submenuRef}>
              {activeGroup.shops.map((shop) => renderShop(shop, true))}
            </div>
          ) : null}
        </div>
      ) : open ? (
        <div className="shop-dropdown__menu" role="listbox" ref={menuRef} onKeyDown={handleKeyDown}>
          {options.map((shop) => renderShop(shop))}
        </div>
      ) : null}
    </div>
  );
};

export default ShopDropdown;
