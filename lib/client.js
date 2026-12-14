// Hand-written client bundle: this file IS the configuration panel the Web GUI
// loads for `dsh-intuition`.
//
// Why hand-written and not compiled: `lib/client.js` is evaluated by the client
// module loader as a script that registers a factory, and that factory is handed
// `require`. The whole contract is ~40 lines of CommonJS, so a bundler would add
// a toolchain to a package whose Host half is dependency-free plain ESM. The
// sibling local plugins (`dsh-healer`, `dsh-tinyfish`) make the same trade.
//
// It renders into `plugins.bundle.config` keyed by the package name, which is
// the slot a third-party bundle's own detail page dispatches. Registering into
// `plugins.item` or `plugins.row.config` instead renders nothing, silently, so
// the key and the slot name below are load-bearing.
//
// Nothing here imports a Harness Client package: `react` and
// `@deepseek-ai/dsh-client-ui-primitives` arrive through the loader's `require`,
// which is also why `dsh.client.inject` names only the packages whose browser
// halves must be present first.
(function () {
  var factory = function (require) {
    var module = { exports: {} };
    var exports = module.exports;

    var primitives = require('@deepseek-ai/dsh-client-ui-primitives');
    var react = require('react');
    var h = react.createElement;

    /** Locale namespace, and the key `plugins.bundle.config` dispatches on. */
    const NS = 'dsh-intuition';

    /** Services this browser half needs before it can draw a form. */
    const inject = ['slots', 'locale', 'configForms'];

    const EN = 'en';

    const STRINGS = {
      en: {
        save: 'Save',
        saving: 'Saving…',
        saveFailed: 'The host did not accept the save.',
        unavailable: 'Intuition is not mounted right now, so its settings cannot be edited.',
        readOnly: 'This profile stores settings read-only.',
        reset: 'Reset',
        overridden: 'Changed',
        invalid: 'This field does not accept that value.',
        groupRouting: 'Routing',
        groupLimits: 'Limits',
        groupApproval: 'Approval reviewer',
        groupGate: 'Intuition gate',
        provider: 'Provider',
        providerHint:
          'Which decision endpoint answers. opencode-free is keyless and free, rate-limited per IP, and its state still leaves the machine — use it to try the tool, not to judge anything private.',
        model: 'Model',
        modelHint:
          'Optional model id, such as jev-1.14 or clef-omni. Empty uses the provider default. Any id runs: this is a menu, not an allowlist.',
        accountId: 'Cloudflare account id',
        accountIdHint:
          'Needed only for the cloudflare provider. Set it here rather than relying on an ambient CLOUDFLARE_ACCOUNT_ID, which this machine may export for a different account.',
        timeoutMs: 'Timeout (ms)',
        timeoutMsHint:
          'How long one judgment may take. A decision model answers in about a second, so this is a ceiling for a stuck route, not a budget.',
        cacheTtlMs: 'Cache (ms)',
        cacheTtlMsHint:
          'How long an identical judgment is answered from memory, in milliseconds. Only an exact repeat of the same route, model, state and questions is reused. Set 0 to always ask.',
        maxStateChars: 'Maximum state length',
        maxStateCharsHint:
          'Longest state sent to the model. A larger state is truncated rather than failed, so a long document still answers on less of its evidence.',
        approvalEnabled: 'Judge permissions instead of asking',
        approvalEnabledHint:
          'A call judged safe above the threshold runs without a prompt; everything else still asks you. A judgment is an estimate, not a sandbox.',
        approvalThreshold: 'Approval threshold',
        approvalThresholdHint:
          'Confidence required before a call runs unprompted, from 0 to 1. Higher means fewer prompts and more calls delegated to you.',
        approvalTools: 'Reviewed tools',
        approvalToolsHint:
          'Comma-separated tool names. Only these are ever judged; every other tool goes to the normal prompt untouched.',
        gateEnabled: 'Review every call in the preset',
        gateEnabledHint:
          'Outside the named permission preset this gate is inert; inside it, a confident low-risk call is allowed and an ambiguous one delegates.',
        gatePreset: 'Permission preset',
        gatePresetHint:
          'The preset whose selection activates the gate. It must match a preset the permission-presets plugin declares, or the gate never fires.',
        gateMinConfidence: 'Gate confidence',
        gateMinConfidenceHint:
          'Confidence the reviewer needs to allow a call on its own, from 0 to 1. Lowering it trades prompts for risk.',
      },
      zh: {
        save: '保存',
        saving: '保存中…',
        saveFailed: '宿主没有接受这次保存。',
        unavailable: 'Intuition 当前未挂载，无法编辑它的设置。',
        readOnly: '当前配置档的设置为只读。',
        reset: '重置',
        overridden: '已修改',
        invalid: '这个字段不接受该值。',
        groupRouting: '路由',
        groupLimits: '限制',
        groupApproval: '授权审查',
        groupGate: 'Intuition 闸门',
        provider: '提供方',
        providerHint:
          '由哪个决策端点作答。opencode-free 无需密钥，按 IP 限流，且状态仍会离开本机——适合试用，不适合判断隐私内容。',
        model: '模型',
        modelHint: '可选的模型 id，如 jev-1.14 或 clef-omni。留空使用提供方默认值。这是菜单而非白名单，任何 id 都会运行。',
        accountId: 'Cloudflare 账户 ID',
        accountIdHint:
          '仅 cloudflare 提供方需要。请显式填写，不要依赖环境变量 CLOUDFLARE_ACCOUNT_ID——本机可能为另一个账户导出了它。',
        timeoutMs: '超时（毫秒）',
        timeoutMsHint: '单次判断的时限。决策模型通常一秒内作答，因此这只是卡住时的上限，不是预算。',
        cacheTtlMs: '缓存（毫秒）',
        cacheTtlMsHint:
          '相同判断在内存中保留多久（毫秒）。只有路由、模型、状态与问题完全一致才会复用。设为 0 表示每次都请求。',
        maxStateChars: '状态最大长度',
        maxStateCharsHint: '发送给模型的状态字符上限。超长会被截断而不是失败，长文档仍会以较少证据作答。',
        approvalEnabled: '用判断替代询问',
        approvalEnabledHint:
          '高于阈值的调用无需打断你；其余情况仍会询问。判断只是估计，不是沙箱。',
        approvalThreshold: '审批阈值',
        approvalThresholdHint: '调用自动执行所需的置信度，取值 0 到 1。越高表示打断越少、交给你的调用越多。',
        approvalTools: '受审查的工具',
        approvalToolsHint: '以逗号分隔的工具名。只有这些会被判断，其他工具仍走普通询问。',
        gateEnabled: '在预设内审查每次调用',
        gateEnabledHint:
          '在指定权限预设之外该闸门不生效；预设内低风险调用会被放行，模糊的调用转交审批。',
        gatePreset: '权限预设',
        gatePresetHint: '激活闸门的预设名，必须与 permission-presets 插件声明的预设一致，否则闸门不会触发。',
        gateMinConfidence: '闸门置信度',
        gateMinConfidenceHint: '放行调用所需的置信度，取值 0 到 1。调低它是以风险换更少的打断。',
      },
    };

    /**
     * One field: its kind, its label and hint, both as keys into the
     * dictionaries above.
     */
    const FIELDS = {
      provider: {
        kind: 'enum',
        label: 'provider',
        hint: 'providerHint',
        choices: [
          'opencode-free',
          'typesafe',
          'vercel',
          'openrouter',
          'commandcode',
          'opencode-go',
          'opencode-zen',
          'cloudflare',
          'custom',
        ],
      },
      model: { kind: 'text', label: 'model', hint: 'modelHint' },
      accountId: { kind: 'text', label: 'accountId', hint: 'accountIdHint' },
      timeoutMs: { kind: 'number', label: 'timeoutMs', hint: 'timeoutMsHint' },
      cacheTtlMs: { kind: 'number', label: 'cacheTtlMs', hint: 'cacheTtlMsHint' },
      maxStateChars: { kind: 'number', label: 'maxStateChars', hint: 'maxStateCharsHint' },
      approvalEnabled: { kind: 'boolean', label: 'approvalEnabled', hint: 'approvalEnabledHint' },
      approvalThreshold: { kind: 'number', label: 'approvalThreshold', hint: 'approvalThresholdHint' },
      approvalTools: { kind: 'list', label: 'approvalTools', hint: 'approvalToolsHint' },
      gateEnabled: { kind: 'boolean', label: 'gateEnabled', hint: 'gateEnabledHint' },
      gatePreset: { kind: 'text', label: 'gatePreset', hint: 'gatePresetHint' },
      gateMinConfidence: { kind: 'number', label: 'gateMinConfidence', hint: 'gateMinConfidenceHint' },
    };

    /**
     * Dotted keys the setting *stores* when the panel field is not its own
     * name. The wire format is flat because the form resolves a field by a plain
     * property lookup, so a nested node renders but never saves.
     */
    const GROUPS = [
      { id: 'routing', title: 'groupRouting', fields: ['provider', 'model', 'accountId'] },
      { id: 'limits', title: 'groupLimits', fields: ['timeoutMs', 'cacheTtlMs', 'maxStateChars'] },
      {
        id: 'approval',
        title: 'groupApproval',
        fields: ['approvalEnabled', 'approvalThreshold', 'approvalTools'],
      },
      {
        id: 'gate',
        title: 'groupGate',
        fields: ['gateEnabled', 'gatePreset', 'gateMinConfidence'],
      },
    ];

    /** Converts between a stored value and the text a control shows. */
    function booleanSpec(field) {
      return {
        field: field,
        format: function (value) {
          return typeof value === 'boolean' ? String(value) : '';
        },
        parse: function (text) {
          var normalised = String(text).trim().toLowerCase();
          if (normalised === 'true') return { kind: 'set', value: true };
          if (normalised === 'false') return { kind: 'set', value: false };
          return undefined;
        },
      };
    }

    function enumSpec(field, choices) {
      return {
        field: field,
        format: function (value) {
          return typeof value === 'string' ? value : '';
        },
        parse: function (text) {
          var trimmed = String(text).trim();
          return choices.indexOf(trimmed) !== -1 ? { kind: 'set', value: trimmed } : undefined;
        },
      };
    }

    /**
     * A list stored as a string array but edited as one comma-separated line.
     * Splitting and re-joining keeps the control a plain text input, and an empty
     * line clears the field so it re-inherits its default.
     */
    function listSpec(field) {
      return {
        field: field,
        format: function (value) {
          return Array.isArray(value) ? value.join(', ') : typeof value === 'string' ? value : '';
        },
        parse: function (text) {
          var trimmed = String(text).trim();
          if (trimmed === '') return { kind: 'clear' };
          var names = trimmed
            .split(',')
            .map(function (name) {
              return name.trim();
            })
            .filter(function (name) {
              return name.length > 0;
            });
          return names.length > 0 ? { kind: 'set', value: names } : undefined;
        },
      };
    }

    function specFor(name) {
      var meta = FIELDS[name];
      if (meta.kind === 'boolean') return booleanSpec(name);
      if (meta.kind === 'enum') return enumSpec(name, meta.choices);
      if (meta.kind === 'list') return listSpec(name);
      if (meta.kind === 'number') return primitives.settingsNumberField(name);
      return primitives.settingsTextField(name);
    }

    /**
     * Resolve one key through the active dictionary, falling back to the key.
     * @param {string} key
     * @param {(key: string) => unknown} t
     * @returns {string}
     */
    function text(key, t) {
      if (typeof t !== 'function') return key;
      var value = t(key);
      return typeof value === 'string' && value.length > 0 ? value : key;
    }

    /** How each provider names itself in the menu. */
    const PROVIDER_LABELS = {
      'opencode-free': 'OpenCode Zen · free',
      typesafe: 'TypeSafe',
      vercel: 'Vercel AI Gateway',
      openrouter: 'OpenRouter',
      commandcode: 'Command Code',
      'opencode-go': 'OpenCode Go',
      'opencode-zen': 'OpenCode Zen',
      cloudflare: 'Cloudflare Workers AI',
      custom: 'Custom endpoint',
    };

    /**
     * One labelled row: label, an overridden badge with its reset, the control,
     * and the hint or the validation message underneath.
     */
    function Field(props) {
      var meta = FIELDS[props.name];
      var state = props.state;
      var id = 'dsh-intuition-' + props.name;
      var disabled = props.shell.writable !== true;
      var hint = text(meta.hint, props.t);
      var message = state.invalid ? text('invalid', props.t) : hint;

      var control;
      if (meta.kind === 'boolean') {
        control = h(primitives.Switch, {
          checked: state.text === 'true',
          disabled: disabled,
          label: text(meta.label, props.t),
          onChange: function (next) {
            props.edit(props.name, String(next));
          },
        });
      } else if (meta.kind === 'enum') {
        control = h(
          'select',
          {
            id: id,
            value: state.text,
            disabled: disabled,
            'aria-invalid': state.invalid || undefined,
            style: selectStyle(),
            onChange: function (event) {
              props.edit(props.name, event.target.value);
            },
          },
          meta.choices.map(function (choice) {
            return h('option', { key: choice, value: choice }, PROVIDER_LABELS[choice] || choice);
          }),
        );
      } else {
        control = h('input', {
          id: id,
          type: meta.kind === 'number' ? 'number' : 'text',
          value: state.text,
          disabled: disabled,
          placeholder: meta.kind === 'list' ? 'bash, write' : '',
          'aria-invalid': state.invalid || undefined,
          style: inputStyle(),
          onChange: function (event) {
            props.edit(props.name, event.target.value);
          },
        });
      }

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px 0' } },
        h(
          'div',
          { style: { alignItems: 'center', display: 'flex', gap: '8px', minWidth: 0 } },
          h(
            'label',
            {
              htmlFor: id,
              style: {
                color: 'var(--dsw-alias-label-primary, inherit)',
                flex: '0 1 auto',
                fontSize: '13px',
                fontWeight: 500,
                lineHeight: 1.5,
                minWidth: 0,
              },
            },
            text(meta.label, props.t),
          ),
          state.overridden
            ? h(
                'span',
                { style: { alignItems: 'center', display: 'inline-flex', gap: '8px' } },
                h(
                  'span',
                  {
                    style: {
                      color: 'var(--dsw-alias-label-tertiary, inherit)',
                      fontSize: '11px',
                      lineHeight: 1.5,
                    },
                  },
                  text('overridden', props.t),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    disabled: disabled,
                    onClick: function () {
                      props.resetField(props.name);
                    },
                    style: linkButtonStyle(),
                  },
                  text('reset', props.t),
                ),
              )
            : null,
          h('div', { style: { flex: '1', minWidth: 0 } }, control)
        ),
        message !== ''
          ? h(
              'p',
              {
                style: {
                  color: state.invalid
                    ? 'var(--dsw-alias-state-error-primary, inherit)'
                    : 'var(--dsw-alias-label-tertiary, inherit)',
                  fontSize: '12px',
                  lineHeight: 1.5,
                  margin: 0,
                },
              },
              message
            )
          : null
      );
    }

    function inputStyle() {
      return {
        background: 'var(--dsw-alias-bg-base, transparent)',
        border: '1px solid var(--dsw-alias-border-base, currentColor)',
        borderRadius: '8px',
        boxSizing: 'border-box',
        color: 'inherit',
        font: 'inherit',
        fontSize: '13px',
        minHeight: '32px',
        padding: '5px 10px',
        width: '100%',
      };
    }

    function selectStyle() {
      return Object.assign({}, inputStyle(), { cursor: 'pointer' });
    }

    function linkButtonStyle() {
      return {
        background: 'none',
        border: 'none',
        color: 'var(--dsw-alias-state-business-primary, inherit)',
        cursor: 'pointer',
        font: 'inherit',
        fontSize: '11px',
        padding: 0,
      };
    }

    /** One titled block of fields, rendered as a plain section. */
    function Group(props) {
      return h(
        'section',
        { style: { padding: '4px 0 8px' } },
        h(
          'h3',
          {
            style: {
              color: 'var(--dsw-alias-label-secondary, inherit)',
              fontSize: '12px',
              fontWeight: 600,
              letterSpacing: '0.02em',
              margin: '12px 0 2px',
              textTransform: 'uppercase',
            },
          },
          text(props.group.title, props.t)
        ),
        props.group.fields.map(function (name) {
          return h(Field, {
            key: name,
            name: name,
            state: props.states[name],
            shell: props.shell,
            edit: props.edit,
            resetField: props.resetField,
            t: props.t,
          });
        })
      );
    }

    /** The panel body, kept separate so a render failure is catchable. */
    function render(props) {
      const missing = ['SettingsForm', 'SettingsFormModel', 'Switch'].filter(function (name) {
        return primitives[name] === undefined;
      });
      if (missing.length > 0) {
        return h(
          'p',
          { role: 'alert', style: { fontSize: '12px', margin: 0 } },
          'dsh-intuition: client primitives missing: ' + missing.join(', ')
        );
      }

      var t = props.t;
      var snapshot = react.useSyncExternalStore(
        props.store.subscribe,
        props.store.getSnapshot,
        props.store.getSnapshot
      );
      var shell = snapshot.shell;

      return h(
        primitives.SettingsForm,
        {
          labels: {
            save: text('save', t),
            saving: text('saving', t),
            saveFailed: text('saveFailed', t),
            unavailable: text('unavailable', t),
            readOnly: text('readOnly', t),
          },
          state: shell,
          onSave: props.save,
          onDiscard: props.discard,
        },
        GROUPS.map(function (group) {
          return h(Group, {
            key: group.id,
            group: group,
            states: snapshot.fields,
            shell: shell,
            edit: props.edit,
            resetField: props.resetField,
            t: t,
          });
        })
      );
    }

    /**
     * The registered component.
     *
     * A throwing component blanks its whole slot entry, so the failure is caught
     * and reported in place instead: a panel that says why it is empty is far
     * easier to diagnose than one that silently is not there.
     */
    function Panel(props) {
      try {
        return render(props);
      } catch (error) {
        return h(
          'p',
          { role: 'alert', style: { fontSize: '12px', margin: 0 } },
          'dsh-intuition: the settings panel failed to render. ' +
            (error instanceof Error ? error.message : String(error))
        );
      }
    }

    /**
     * Draw the panel on the bundle's detail page.
     * @param ctx - the browser plugin context.
     */
    function apply(ctx) {
      ctx.effect(function () {
        try {
          return ctx.locale.register(NS, { en: STRINGS[EN], zh: STRINGS.zh });
        } catch (error) {
          console.error('[dsh-intuition] locale registration failed:', error);
          return undefined;
        }
      }, 'dsh-intuition: dictionaries');

      // No scope, no card: registering one anyway produces an entry whose
      // `available` is false forever, which renders nothing and is
      // indistinguishable from a working card that simply has no fields.
      var scope = ctx.configForms.get(NS);
      if (scope === undefined) return;

      var specs = Object.keys(FIELDS).map(specFor);
      var model = new primitives.SettingsFormModel(scope, specs, []);
      var store = model.bind(function () {
        return {
          fields: Object.fromEntries(
            specs.map(function (spec) {
              return [spec.field, model.field(spec.field)];
            })
          ),
          shell: model.shell(),
        };
      });

      ctx.effect(function () {
        return function () {
          model.dispose();
        };
      }, 'dsh-intuition: form');

      ctx.effect(function () {
        var stop = ctx.configForms.whileServed([NS], function () {
          var dispose = ctx.slots.inject('plugins.bundle.config', function () {
            return ctx.slots.register(
              {
                name: 'plugins.bundle.config',
                // Keyed by npm package name: this is how the bundle's detail
                // page finds its own configuration.
                key: NS,
                locale: NS,
                inject: function () {
                  return Object.assign({ store: store }, model.actions());
                },
              },
              Panel
            );
          });
          return function () {
            if (typeof dispose === 'function') dispose();
          };
        });
        return function () {
          if (typeof stop === 'function') stop();
        };
      }, 'dsh-intuition: panel');
    }

    exports.apply = apply;
    exports.inject = inject;
    exports.Panel = Panel;
    exports.STRINGS = STRINGS;
    exports.FIELDS = FIELDS;
    exports.GROUPS = GROUPS;
    exports.NS = NS;

    return module.exports;
  };

  if (typeof window !== 'undefined' && window.__ModuleLoader__) {
    window.__ModuleLoader__.load({ id: 'dsh-intuition', factory: factory });
  } else if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require);
  }
})();
